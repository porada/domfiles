import {
	appendFile,
	copyFile,
	lstat,
	mkdir,
	mkdtempDisposable,
	readlink,
	realpath,
	rm,
	symlink,
	writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import {
	createFixture,
	GIT_ENV,
	REPOSITORY,
	runCommand,
	runGit,
	writeExecutable,
} from './fixtures.ts';

// Tailscale setup must fail when it resolves `Cellar/tailscale`. Leave `Cellar`
// out of the fixture because GNU `realpath` accepts a missing final component.
const BREW_STUB = `#!/bin/sh
printf 'brew %s\\n' "$*" >> "$COMMAND_LOG"

if [ -n "\${BREW_FAIL-}" ] && [ "$1 $2 $3" = "install --quiet $BREW_FAIL" ]; then
  exit 1
fi

has() {
  for name in $1; do
    if [ "$name" = "$2" ]; then
      return 0
    fi
  done

  return 1
}

case "$*" in
  --version) printf 'Homebrew 0.0.0\\n' ;;
  --prefix) printf '%s\\n' "$FAKE_PREFIX" ;;
  '--cellar '*) printf '%s/Cellar/%s\\n' "$FAKE_PREFIX" "$2" ;;
  '--prefix '*) printf '%s/%s\\n' "$FAKE_PREFIX" "$2" ;;
  'info '*) printf '%s\\n' '{"formulae":[{"installed":[{"installed_on_request":true}],"keg_only":false,"linked_keg":"1.0"}]}' ;;
  'list --cask') printf '%s\\n' $BREW_CASKS ;;
  'list --cask --versions '*) has "$BREW_CASKS" "$4" ;;
  'list --formula') printf '%s\\n' $BREW_FORMULAS ;;
  'list --formula --versions '*) has "$BREW_FORMULAS" "$4" ;;
esac
`;

const CASKS = ['claude-code@latest', 'codex', 'google-chrome', 'zed'];

const FORMULAS = [
	'actionlint',
	'cmark-gfm',
	'coreutils',
	'fd',
	'fish',
	'fisher',
	'gh',
	'git',
	'jq',
	'just',
	'mole',
	'node',
	'pandoc',
	'pnpm',
	'ripgrep',
	'rust',
	'shellcheck',
	'tailscale',
	'vim',
	'yarn',
	'yq',
	'zizmor',
];

const PACKAGE_TEST_TIMEOUT = 20_000;

async function createPackageFixture(directory: string) {
	await createFixture(directory);

	const checkout = join(directory, 'domfiles');
	const modules = join(checkout, 'home/.local/share/domfiles/sync');
	const stubs = join(directory, 'stubs');
	const diffHighlight = join(
		directory,
		'prefix/git/share/git-core/contrib/diff-highlight'
	);

	for (const module of ['core', 'install', 'migrate', 'setup']) {
		await copyFile(
			join(REPOSITORY, 'home/.local/share/domfiles/sync', module),
			join(modules, module)
		);
	}

	await appendFile(
		join(modules, 'install'),
		'\nprovision_jq() (\n  install -d "$HOME/jq-hook"\n  printf \'hook jq %s\\n\' "$1" >> "$COMMAND_LOG"\n)\n'
	);
	await mkdir(diffHighlight, { recursive: true });
	await writeFile(join(diffHighlight, 'diff-highlight'), '');

	for (const source of ['.agents', 'home/.claude', 'skills']) {
		await mkdir(join(checkout, source), { recursive: true });
	}

	await rm(join(stubs, 'git'));
	await writeExecutable(join(stubs, 'brew'), BREW_STUB);

	for (const command of ['chsh', 'defaults', 'fish', 'pnpm', 'sudo', 'vim']) {
		await writeExecutable(
			join(stubs, command),
			`#!/bin/sh\nprintf '${command} %s\\n' "$*" >> "$COMMAND_LOG"\n`
		);
	}

	for (const command of ['launchctl', 'xcodebuild']) {
		await writeExecutable(join(stubs, command), '#!/bin/sh\nexit 1\n');
	}

	for (const { hook, hookDirectory } of [
		{ hook: 'provision_codex', hookDirectory: directory },
		{ hook: 'provision_fd', hookDirectory: stubs },
	]) {
		await writeExecutable(
			join(hookDirectory, hook),
			`#!/bin/sh\nprintf '${hook} %s\\n' "$*" >> "$COMMAND_LOG"\n`
		);
	}

	await writeExecutable(
		join(stubs, 'curl'),
		[
			'#!/bin/sh',
			'printf \'curl %s\\n\' "$*" >> "$COMMAND_LOG"',
			'',
			'while [ $# -gt 0 ]; do',
			'  if [ "$1" = --output ]; then',
			'    mkdir -p "$(dirname "$2")"',
			'    printf \'plug\\n\' > "$2"',
			'  fi',
			'',
			'  shift',
			'done',
			'',
		].join('\n')
	);
	await writeExecutable(
		join(stubs, 'getent'),
		"#!/bin/sh\nprintf 'foo:x:1:1:foo:/home/foo:/bin/zsh\\n'\n"
	);
	await writeExecutable(
		join(stubs, 'id'),
		"#!/bin/sh\ncase \"$1\" in -P) printf 'foo:*:1:1::0:0:foo:/home/foo:/bin/zsh\\n' ;; *) printf 'foo\\n' ;; esac\n"
	);
	await writeExecutable(
		join(stubs, 'uname'),
		"#!/bin/sh\ncase \"$1\" in -s) printf 'Darwin\\n' ;; *) printf 'foo\\n' ;; esac\n"
	);
	runGit(checkout, ['init', '--quiet', '--initial-branch=foo']);
	runGit(checkout, ['add', '--all']);
	runGit(checkout, ['commit', '--quiet', '--message=foo']);

	return {
		checkout: await realpath(checkout),
		env: {
			...GIT_ENV,
			FAKE_PREFIX: join(directory, 'prefix'),
			PATH: `${stubs}::${process.env.PATH ?? ''}`,
		},
	};
}

// Sync lists each skill it links, and that list changes with the repository.
function replaceSkillList(output: string) {
	return output.replace(
		/(?<=^· Linking agent skills\n)(?:✓ .+\n)+/m,
		'<skills>\n'
	);
}

async function createTailscaleKeg(directory: string) {
	const keg = join(directory, 'prefix/Cellar/tailscale/1.0');

	await mkdir(keg, { recursive: true });
	await symlink(keg, join(directory, 'prefix/tailscale'));
}

test(
	'refreshes links without `brew update` in a core sync with no missing packages',
	{ timeout: PACKAGE_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const { checkout, env } = await createPackageFixture(directory.path);
		const skills = join(directory.path, 'home/.agents/skills');

		await mkdir(skills, { recursive: true });
		await symlink(join(checkout, 'skills/prose'), join(skills, 'prose'));

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			{
				...env,
				BREW_CASKS: CASKS.join(' '),
				BREW_FORMULAS: FORMULAS.join(' '),
			}
		);

		expect(result.status).toBe(0);
		expect(result.commands).toMatchInlineSnapshot(`
			"brew --version
			brew list --formula
			brew list --cask
			pnpm --dir <directory>/domfiles --loglevel=error install --frozen-lockfile
			"
		`);
		expect(replaceSkillList(result.stdout)).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			Skipping repository update on branch \`foo\`

			· Cleaning up outdated agent skills

			· Linking domfiles

			· Linking agent instructions

			· Linking agent skills
			<skills>

			· Checking Homebrew packages
			✓ All packages installed

			· Installing \`pnpm\` dependencies
			"
		`);
		expect(result.stderr).toMatchInlineSnapshot(`
			"$ rm -f ~/.agents/skills/prose
			$ mkdir -p ~/.claude
			$ chmod 700 ~/.claude
			$ ln -s <directory>/domfiles/home/.claude/settings.json ~/.claude/settings.json
			$ ln -s <directory>/domfiles/home/.config ~/.config
			$ ln -s <directory>/domfiles/home/.curlrc ~/.curlrc
			$ ln -s <directory>/domfiles/home/.local/bin ~/.local/bin
			$ ln -s <directory>/domfiles/home/.vimrc ~/.vimrc
			$ ln -s <directory>/domfiles/.agents/GLOBAL.md ~/.agents/GLOBAL.md
			$ ln -s <directory>/domfiles/.agents/GLOBAL.md ~/.claude/CLAUDE.md
			$ mkdir -p ~/.codex
			$ chmod 700 ~/.codex
			$ ln -s <directory>/domfiles/.agents/GLOBAL.md ~/.codex/AGENTS.md
			$ mkdir -p ~/.gemini
			$ chmod 700 ~/.gemini
			$ ln -s <directory>/domfiles/.agents/ANTIGRAVITY.md ~/.gemini/AGENTS.md
			$ pnpm --dir <directory>/domfiles --loglevel=error install --frozen-lockfile
			"
		`);
		await expect(lstat(join(skills, 'prose'))).rejects.toMatchObject({
			code: 'ENOENT',
		});
		await expect(
			readlink(join(skills, 'human-facing-writing'))
		).resolves.toBe(join(checkout, 'skills/human-facing-writing'));
	}
);

test(
	'keeps links that already point at their source and replaces other links',
	{ timeout: PACKAGE_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const { checkout, env } = await createPackageFixture(directory.path);
		const current = join(directory.path, 'home/.config');
		const newline = join(directory.path, 'home/.curlrc');
		const stale = join(directory.path, 'home/.vimrc');

		await symlink(join(checkout, 'home/.config'), current);
		await symlink(`${join(checkout, 'home/.curlrc')}\n`, newline);
		await symlink(join(directory.path, 'foo'), stale);

		const before = await lstat(current, { bigint: true });
		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			{
				...env,
				BREW_CASKS: CASKS.join(' '),
				BREW_FORMULAS: FORMULAS.join(' '),
			}
		);
		const after = await lstat(current, { bigint: true });

		expect(result.status).toBe(0);
		expect({ ctimeNs: after.ctimeNs, ino: after.ino }).toStrictEqual({
			ctimeNs: before.ctimeNs,
			ino: before.ino,
		});
		await expect(readlink(newline)).resolves.toBe(
			join(checkout, 'home/.curlrc')
		);
		await expect(readlink(stale)).resolves.toBe(
			join(checkout, 'home/.vimrc')
		);
	}
);

test(
	'installs missing packages and runs only their core hooks',
	{ timeout: PACKAGE_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const { env } = await createPackageFixture(directory.path);
		const missing = new Set([
			'fd',
			'git',
			'jq',
			'pnpm',
			'tailscale',
			'vim',
		]);

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			{
				...env,
				BREW_CASKS: CASKS.filter((cask) => cask !== 'codex').join(' '),
				BREW_FORMULAS: [
					...FORMULAS.filter((formula) => !missing.has(formula)),
					'codex',
				].join(' '),
			}
		);
		const hookDirectory = await lstat(join(directory.path, 'home/jq-hook'));

		expect(result.status).toBe(0);
		expect(result.commands).toMatchInlineSnapshot(`
			"brew --version
			brew list --formula
			brew list --cask
			brew update --quiet
			brew list --formula --versions git
			brew install --quiet git
			brew info git --json=v2
			brew --prefix git
			brew list --formula --versions pnpm
			brew install --quiet pnpm
			brew info pnpm --json=v2
			brew list --cask --versions codex
			brew install --quiet codex --cask
			brew list --formula --versions fd
			brew install --quiet fd
			brew info fd --json=v2
			brew list --formula --versions jq
			brew install --quiet jq
			brew info jq --json=v2
			hook jq core
			brew list --formula --versions vim
			brew install --quiet vim
			brew info vim --json=v2
			brew list --formula --versions tailscale
			brew install --quiet tailscale
			brew info tailscale --json=v2
			brew --cellar tailscale
			pnpm --dir <directory>/domfiles --loglevel=error install --frozen-lockfile
			"
		`);
		expect(replaceSkillList(result.stdout)).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			Skipping repository update on branch \`foo\`

			· Linking domfiles

			· Linking agent instructions

			· Linking agent skills
			<skills>

			· Checking Homebrew packages

			· Ensuring \`brew\` is up to date

			· Installing \`git\`

			· Linking Homebrew-installed tools

			· Installing \`pnpm\`

			· Installing \`codex\`

			· Installing \`fd\`

			· Installing \`jq\`

			· Installing \`vim\`

			· Installing \`tailscale\`

			· Setting up Tailscale

			· Installing \`pnpm\` dependencies
			"
		`);
		expect(result.stderr).toMatchInlineSnapshot(`
			"$ mkdir -p ~/.claude
			$ chmod 700 ~/.claude
			$ ln -s <directory>/domfiles/home/.claude/settings.json ~/.claude/settings.json
			$ ln -s <directory>/domfiles/home/.config ~/.config
			$ ln -s <directory>/domfiles/home/.curlrc ~/.curlrc
			$ ln -s <directory>/domfiles/home/.local/bin ~/.local/bin
			$ ln -s <directory>/domfiles/home/.vimrc ~/.vimrc
			$ mkdir -p ~/.agents
			$ chmod 700 ~/.agents
			$ ln -s <directory>/domfiles/.agents/GLOBAL.md ~/.agents/GLOBAL.md
			$ ln -s <directory>/domfiles/.agents/GLOBAL.md ~/.claude/CLAUDE.md
			$ mkdir -p ~/.codex
			$ chmod 700 ~/.codex
			$ ln -s <directory>/domfiles/.agents/GLOBAL.md ~/.codex/AGENTS.md
			$ mkdir -p ~/.gemini
			$ chmod 700 ~/.gemini
			$ ln -s <directory>/domfiles/.agents/ANTIGRAVITY.md ~/.gemini/AGENTS.md
			$ brew update --quiet
			$ brew install --quiet git
			$ ln -s <directory>/prefix/git/share/git-core/contrib/diff-highlight/diff-highlight ~/.local/bin/git-diff-highlight
			$ brew install --quiet pnpm
			$ brew install --quiet codex --cask
			$ brew install --quiet fd
			$ brew install --quiet jq
			$ brew install --quiet vim
			$ brew install --quiet tailscale
			realpath: <directory>/prefix/Cellar/tailscale: No such file or directory
			× Failed to set up Tailscale
			$ pnpm --dir <directory>/domfiles --loglevel=error install --frozen-lockfile
			"
		`);
		expect(hookDirectory.isDirectory()).toBe(true);
	}
);

test(
	'runs hooks for installed packages before system setup in the install stage',
	{ timeout: PACKAGE_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const { env } = await createPackageFixture(directory.path);

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', 'install'],
			{
				...env,
				BREW_CASKS: CASKS.join(' '),
				BREW_FORMULAS: FORMULAS.join(' '),
			}
		);

		expect(result.status).toBe(0);
		expect(result.commands).toMatchInlineSnapshot(`
			"brew --version
			brew analytics off
			brew update --quiet
			brew upgrade --overwrite
			brew list --formula --versions fish
			brew info fish --json=v2
			brew list --formula --versions fisher
			brew info fisher --json=v2
			brew list --formula --versions git
			brew info git --json=v2
			brew --prefix git
			brew list --formula --versions node
			brew info node --json=v2
			brew list --formula --versions pnpm
			brew info pnpm --json=v2
			fish --command pnpm completion fish > "$argv" -- <directory>/domfiles/home/.config/fish/completions/pnpm.fish
			pnpm config set --global macosBackup --json {
			  "excludeModulesDir": true,
			  "excludeStoreDir": true
			}
			brew list --formula --versions actionlint
			brew info actionlint --json=v2
			brew list --cask --versions claude-code@latest
			brew list --formula --versions cmark-gfm
			brew info cmark-gfm --json=v2
			brew list --cask --versions codex
			brew list --formula --versions coreutils
			brew info coreutils --json=v2
			brew list --formula --versions fd
			brew info fd --json=v2
			brew list --formula --versions gh
			brew info gh --json=v2
			brew list --formula --versions jq
			brew info jq --json=v2
			hook jq full
			brew list --formula --versions pandoc
			brew info pandoc --json=v2
			brew list --formula --versions ripgrep
			brew info ripgrep --json=v2
			brew list --formula --versions shellcheck
			brew info shellcheck --json=v2
			brew list --formula --versions vim
			brew info vim --json=v2
			curl --fail --location --remove-on-error https://raw.githubusercontent.com/junegunn/vim-plug/master/plug.vim --output <directory>/home/.vim/autoload/plug.vim --create-dirs
			brew list --formula --versions yarn
			brew info yarn --json=v2
			brew list --formula --versions yq
			brew info yq --json=v2
			brew list --formula --versions zizmor
			brew info zizmor --json=v2
			brew list --cask --versions google-chrome
			brew list --formula --versions just
			brew info just --json=v2
			brew list --formula --versions mole
			brew info mole --json=v2
			brew list --formula --versions rust
			brew info rust --json=v2
			brew list --formula --versions tailscale
			brew info tailscale --json=v2
			brew --cellar tailscale
			brew list --cask --versions zed
			pnpm --dir <directory>/domfiles --loglevel=error install --frozen-lockfile
			brew --prefix
			"
		`);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Installing dependencies

			· Ensuring \`brew\` is up to date

			· Linking Homebrew-installed tools

			· Configuring \`pnpm\`

			· Installing \`vim-plug\`
			↓ https://raw.githubusercontent.com/junegunn/vim-plug/master/plug.vim
			✓ ~/.vim/autoload/plug.vim

			· Setting up Tailscale

			· Installing \`pnpm\` dependencies
			▴ Setting \`fish\` as the default shell requires an interactive terminal
			"
		`);
		expect(result.stderr).toMatchInlineSnapshot(`
			"$ brew analytics off
			$ brew update --quiet
			$ brew upgrade --overwrite
			$ mkdir -p ~/.local/bin
			$ chmod 700 ~/.local/bin
			$ ln -s <directory>/prefix/git/share/git-core/contrib/diff-highlight/diff-highlight ~/.local/bin/git-diff-highlight
			$ mkdir -p <directory>/domfiles/home/.config/fish/completions
			$ chmod 700 <directory>/domfiles/home/.config/fish/completions
			$ fish --command 'pnpm completion fish > "$argv"' -- <directory>/domfiles/home/.config/fish/completions/pnpm.fish
			$ pnpm config set --global macosBackup --json '{
			  "excludeModulesDir": true,
			  "excludeStoreDir": true
			}'
			realpath: <directory>/prefix/Cellar/tailscale: No such file or directory
			× Failed to set up Tailscale
			$ pnpm --dir <directory>/domfiles --loglevel=error install --frozen-lockfile
			"
		`);
	}
);

test(
	'skips the frozen `pnpm` install for a dirty checkout during a core sync',
	{ timeout: PACKAGE_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const { checkout, env } = await createPackageFixture(directory.path);

		await appendFile(
			join(checkout, 'home/.local/bin/domfiles-dependencies'),
			'\n'
		);

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			{
				...env,
				BREW_CASKS: CASKS.join(' '),
				BREW_FORMULAS: FORMULAS.join(' '),
			}
		);

		expect(result.status).toBe(0);
		expect(result.commands).toMatchInlineSnapshot(`
			"brew --version
			brew list --formula
			brew list --cask
			"
		`);
		expect(replaceSkillList(result.stdout)).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			Skipping repository update on branch \`foo\`

			· Linking domfiles

			· Linking agent instructions

			· Linking agent skills
			<skills>

			· Checking Homebrew packages
			✓ All packages installed

			· Installing \`pnpm\` dependencies
			▴ The repository contains uncommitted changes. Skipping \`pnpm install\`
			"
		`);
		expect(result.stderr).toMatchInlineSnapshot(`
			"$ mkdir -p ~/.claude
			$ chmod 700 ~/.claude
			$ ln -s <directory>/domfiles/home/.claude/settings.json ~/.claude/settings.json
			$ ln -s <directory>/domfiles/home/.config ~/.config
			$ ln -s <directory>/domfiles/home/.curlrc ~/.curlrc
			$ ln -s <directory>/domfiles/home/.local/bin ~/.local/bin
			$ ln -s <directory>/domfiles/home/.vimrc ~/.vimrc
			$ mkdir -p ~/.agents
			$ chmod 700 ~/.agents
			$ ln -s <directory>/domfiles/.agents/GLOBAL.md ~/.agents/GLOBAL.md
			$ ln -s <directory>/domfiles/.agents/GLOBAL.md ~/.claude/CLAUDE.md
			$ mkdir -p ~/.codex
			$ chmod 700 ~/.codex
			$ ln -s <directory>/domfiles/.agents/GLOBAL.md ~/.codex/AGENTS.md
			$ mkdir -p ~/.gemini
			$ chmod 700 ~/.gemini
			$ ln -s <directory>/domfiles/.agents/ANTIGRAVITY.md ~/.gemini/AGENTS.md
			"
		`);
	}
);

test(
	'stops a core sync before hooks when a package fails to install',
	{ timeout: PACKAGE_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const { env } = await createPackageFixture(directory.path);

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			{
				...env,
				BREW_CASKS: CASKS.join(' '),
				BREW_FAIL: 'git',
				BREW_FORMULAS: FORMULAS.filter(
					(formula) => formula !== 'git'
				).join(' '),
			}
		);

		expect(result.status).toBe(1);
		expect(result.commands).toMatchInlineSnapshot(`
			"brew --version
			brew list --formula
			brew list --cask
			brew update --quiet
			brew list --formula --versions git
			brew install --quiet git
			"
		`);
		expect(replaceSkillList(result.stdout)).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			Skipping repository update on branch \`foo\`

			· Linking domfiles

			· Linking agent instructions

			· Linking agent skills
			<skills>

			· Checking Homebrew packages

			· Ensuring \`brew\` is up to date

			· Installing \`git\`
			"
		`);
		expect(result.stderr).toMatchInlineSnapshot(`
			"$ mkdir -p ~/.claude
			$ chmod 700 ~/.claude
			$ ln -s <directory>/domfiles/home/.claude/settings.json ~/.claude/settings.json
			$ ln -s <directory>/domfiles/home/.config ~/.config
			$ ln -s <directory>/domfiles/home/.curlrc ~/.curlrc
			$ ln -s <directory>/domfiles/home/.local/bin ~/.local/bin
			$ ln -s <directory>/domfiles/home/.vimrc ~/.vimrc
			$ mkdir -p ~/.agents
			$ chmod 700 ~/.agents
			$ ln -s <directory>/domfiles/.agents/GLOBAL.md ~/.agents/GLOBAL.md
			$ ln -s <directory>/domfiles/.agents/GLOBAL.md ~/.claude/CLAUDE.md
			$ mkdir -p ~/.codex
			$ chmod 700 ~/.codex
			$ ln -s <directory>/domfiles/.agents/GLOBAL.md ~/.codex/AGENTS.md
			$ mkdir -p ~/.gemini
			$ chmod 700 ~/.gemini
			$ ln -s <directory>/domfiles/.agents/ANTIGRAVITY.md ~/.gemini/AGENTS.md
			$ brew update --quiet
			$ brew install --quiet git
			"
		`);
	}
);

test.each([
	['from a Tailscale client', '100.127.255.254 50000 192.168.1.2 22'],
	['from another Tailscale client', '100.80.1.2 50000 192.168.1.2 22'],
	['to a Tailscale IPv4 address', '192.168.1.3 50000 100.64.0.1 22'],
	['to another Tailscale IPv4 address', '192.168.1.3 50000 100.100.1.1 22'],
	['to a Tailscale IPv6 address', 'fd00::2 50000 fd7a:115c:a1e0::1 22'],
	['through an IPv4 loopback relay', '127.0.0.2 50000 127.0.0.1 22'],
	[
		'through a relay to a local network address',
		'192.168.1.2 50000 192.168.1.2 22',
	],
	['with an incomplete connection', '192.168.1.3 50000 192.168.1.2'],
])(
	'skips Tailscale setup over SSH %s',
	{ timeout: PACKAGE_TEST_TIMEOUT },
	async (_, connection) => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const { env } = await createPackageFixture(directory.path);

		await createTailscaleKeg(directory.path);

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', 'install'],
			{
				...env,
				BREW_CASKS: CASKS.join(' '),
				BREW_FORMULAS: FORMULAS.join(' '),
				SSH_CONNECTION: connection,
			}
		);

		expect(result.status).toBe(0);
		expect(result.commands).toMatchInlineSnapshot(`
			"brew --version
			brew analytics off
			brew update --quiet
			brew upgrade --overwrite
			brew list --formula --versions fish
			brew info fish --json=v2
			brew list --formula --versions fisher
			brew info fisher --json=v2
			brew list --formula --versions git
			brew info git --json=v2
			brew --prefix git
			brew list --formula --versions node
			brew info node --json=v2
			brew list --formula --versions pnpm
			brew info pnpm --json=v2
			fish --command pnpm completion fish > "$argv" -- <directory>/domfiles/home/.config/fish/completions/pnpm.fish
			pnpm config set --global macosBackup --json {
			  "excludeModulesDir": true,
			  "excludeStoreDir": true
			}
			brew list --formula --versions actionlint
			brew info actionlint --json=v2
			brew list --cask --versions claude-code@latest
			brew list --formula --versions cmark-gfm
			brew info cmark-gfm --json=v2
			brew list --cask --versions codex
			brew list --formula --versions coreutils
			brew info coreutils --json=v2
			brew list --formula --versions fd
			brew info fd --json=v2
			brew list --formula --versions gh
			brew info gh --json=v2
			brew list --formula --versions jq
			brew info jq --json=v2
			hook jq full
			brew list --formula --versions pandoc
			brew info pandoc --json=v2
			brew list --formula --versions ripgrep
			brew info ripgrep --json=v2
			brew list --formula --versions shellcheck
			brew info shellcheck --json=v2
			brew list --formula --versions vim
			brew info vim --json=v2
			curl --fail --location --remove-on-error https://raw.githubusercontent.com/junegunn/vim-plug/master/plug.vim --output <directory>/home/.vim/autoload/plug.vim --create-dirs
			brew list --formula --versions yarn
			brew info yarn --json=v2
			brew list --formula --versions yq
			brew info yq --json=v2
			brew list --formula --versions zizmor
			brew info zizmor --json=v2
			brew list --cask --versions google-chrome
			brew list --formula --versions just
			brew info just --json=v2
			brew list --formula --versions mole
			brew info mole --json=v2
			brew list --formula --versions rust
			brew info rust --json=v2
			brew list --formula --versions tailscale
			brew info tailscale --json=v2
			brew --cellar tailscale
			brew --prefix tailscale
			brew list --cask --versions zed
			pnpm --dir <directory>/domfiles --loglevel=error install --frozen-lockfile
			brew --prefix
			"
		`);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Installing dependencies

			· Ensuring \`brew\` is up to date

			· Linking Homebrew-installed tools

			· Configuring \`pnpm\`

			· Installing \`vim-plug\`
			↓ https://raw.githubusercontent.com/junegunn/vim-plug/master/plug.vim
			✓ ~/.vim/autoload/plug.vim

			· Setting up Tailscale
			▴ Tailscale setup requires a local session or SSH outside Tailscale

			· Installing \`pnpm\` dependencies
			▴ Setting \`fish\` as the default shell requires an interactive terminal
			"
		`);
		expect(result.stderr).toMatchInlineSnapshot(`
			"$ brew analytics off
			$ brew update --quiet
			$ brew upgrade --overwrite
			$ mkdir -p ~/.local/bin
			$ chmod 700 ~/.local/bin
			$ ln -s <directory>/prefix/git/share/git-core/contrib/diff-highlight/diff-highlight ~/.local/bin/git-diff-highlight
			$ mkdir -p <directory>/domfiles/home/.config/fish/completions
			$ chmod 700 <directory>/domfiles/home/.config/fish/completions
			$ fish --command 'pnpm completion fish > "$argv"' -- <directory>/domfiles/home/.config/fish/completions/pnpm.fish
			$ pnpm config set --global macosBackup --json '{
			  "excludeModulesDir": true,
			  "excludeStoreDir": true
			}'
			$ pnpm --dir <directory>/domfiles --loglevel=error install --frozen-lockfile
			"
		`);
	}
);

test.each([
	['on the local network', '192.168.1.3 50000 192.168.1.2 22'],
	['next to the Tailscale IPv4 range', '100.128.0.1 50000 100.63.255.255 22'],
])(
	'continues Tailscale setup over SSH %s',
	{ timeout: PACKAGE_TEST_TIMEOUT },
	async (_, connection) => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const { env } = await createPackageFixture(directory.path);

		await createTailscaleKeg(directory.path);

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', 'install'],
			{
				...env,
				BREW_CASKS: CASKS.join(' '),
				BREW_FORMULAS: FORMULAS.join(' '),
				SSH_CONNECTION: connection,
			}
		);

		expect(result.status).toBe(0);
		expect(result.commands).toMatchInlineSnapshot(`
			"brew --version
			brew analytics off
			brew update --quiet
			brew upgrade --overwrite
			brew list --formula --versions fish
			brew info fish --json=v2
			brew list --formula --versions fisher
			brew info fisher --json=v2
			brew list --formula --versions git
			brew info git --json=v2
			brew --prefix git
			brew list --formula --versions node
			brew info node --json=v2
			brew list --formula --versions pnpm
			brew info pnpm --json=v2
			fish --command pnpm completion fish > "$argv" -- <directory>/domfiles/home/.config/fish/completions/pnpm.fish
			pnpm config set --global macosBackup --json {
			  "excludeModulesDir": true,
			  "excludeStoreDir": true
			}
			brew list --formula --versions actionlint
			brew info actionlint --json=v2
			brew list --cask --versions claude-code@latest
			brew list --formula --versions cmark-gfm
			brew info cmark-gfm --json=v2
			brew list --cask --versions codex
			brew list --formula --versions coreutils
			brew info coreutils --json=v2
			brew list --formula --versions fd
			brew info fd --json=v2
			brew list --formula --versions gh
			brew info gh --json=v2
			brew list --formula --versions jq
			brew info jq --json=v2
			hook jq full
			brew list --formula --versions pandoc
			brew info pandoc --json=v2
			brew list --formula --versions ripgrep
			brew info ripgrep --json=v2
			brew list --formula --versions shellcheck
			brew info shellcheck --json=v2
			brew list --formula --versions vim
			brew info vim --json=v2
			curl --fail --location --remove-on-error https://raw.githubusercontent.com/junegunn/vim-plug/master/plug.vim --output <directory>/home/.vim/autoload/plug.vim --create-dirs
			brew list --formula --versions yarn
			brew info yarn --json=v2
			brew list --formula --versions yq
			brew info yq --json=v2
			brew list --formula --versions zizmor
			brew info zizmor --json=v2
			brew list --cask --versions google-chrome
			brew list --formula --versions just
			brew info just --json=v2
			brew list --formula --versions mole
			brew info mole --json=v2
			brew list --formula --versions rust
			brew info rust --json=v2
			brew list --formula --versions tailscale
			brew info tailscale --json=v2
			brew --cellar tailscale
			brew --prefix tailscale
			brew list --cask --versions zed
			pnpm --dir <directory>/domfiles --loglevel=error install --frozen-lockfile
			brew --prefix
			"
		`);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Installing dependencies

			· Ensuring \`brew\` is up to date

			· Linking Homebrew-installed tools

			· Configuring \`pnpm\`

			· Installing \`vim-plug\`
			↓ https://raw.githubusercontent.com/junegunn/vim-plug/master/plug.vim
			✓ ~/.vim/autoload/plug.vim

			· Setting up Tailscale
			▴ Tailscale setup requires an interactive terminal

			· Installing \`pnpm\` dependencies
			▴ Setting \`fish\` as the default shell requires an interactive terminal
			"
		`);
		expect(result.stderr).toMatchInlineSnapshot(`
			"$ brew analytics off
			$ brew update --quiet
			$ brew upgrade --overwrite
			$ mkdir -p ~/.local/bin
			$ chmod 700 ~/.local/bin
			$ ln -s <directory>/prefix/git/share/git-core/contrib/diff-highlight/diff-highlight ~/.local/bin/git-diff-highlight
			$ mkdir -p <directory>/domfiles/home/.config/fish/completions
			$ chmod 700 <directory>/domfiles/home/.config/fish/completions
			$ fish --command 'pnpm completion fish > "$argv"' -- <directory>/domfiles/home/.config/fish/completions/pnpm.fish
			$ pnpm config set --global macosBackup --json '{
			  "excludeModulesDir": true,
			  "excludeStoreDir": true
			}'
			$ pnpm --dir <directory>/domfiles --loglevel=error install --frozen-lockfile
			"
		`);
	}
);
