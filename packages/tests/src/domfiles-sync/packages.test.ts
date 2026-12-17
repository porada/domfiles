import { execFileSync } from 'node:child_process';
import { existsSync, globSync } from 'node:fs';
import {
	appendFile,
	copyFile,
	lstat,
	mkdir,
	readdir,
	readFile,
	readlink,
	realpath,
	rm,
	symlink,
	writeFile,
} from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import {
	CASKS,
	createFixture,
	createTestDirectory,
	fixturePath,
	FORMULAS,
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
  '--prefix tailscale') printf '%s\\n' "\${TAILSCALE_PREFIX:-$FAKE_PREFIX/tailscale}" ;;
  '--prefix '*) printf '%s/%s\\n' "$FAKE_PREFIX" "$2" ;;
  'info --json=v2 --installed')
    if [ "$BREW_INFO_FAIL" = 1 ]; then exit 1; fi
    jq -n --arg mixed "$BREW_MIXED" --arg repair "$BREW_REPAIR" --arg formulas "$BREW_FORMULAS" --arg casks "$BREW_CASKS" '
      { formulae: ($formulas | split(" ") | map({name: ., installed: (if . == "tailscale" and $mixed == "1" then [{installed_on_request: false}, {installed_on_request: true}] else [{installed_on_request: (. != "fish" or $repair != "1")}] end), keg_only: false})),
        casks: ($casks | split(" ") | map({token: .})) }'
    ;;
  'info fish --json=v2')
    if [ "$BREW_REPAIR" = 1 ]; then
      printf '%s\\n' '{"formulae":[{"installed":[{"installed_on_request":false}],"keg_only":true,"linked_keg":null}]}'
    else
      printf '%s\\n' '{"formulae":[{"installed":[{"installed_on_request":true}],"keg_only":false,"linked_keg":"1.0"}]}'
    fi
    ;;
  'info tailscale --json=v2')
    if [ "$BREW_MIXED" = 1 ]; then
      printf '%s\\n' '{"formulae":[{"installed":[{"installed_on_request":false},{"installed_on_request":true}],"keg_only":false}]}'
    else
      printf '%s\\n' '{"formulae":[{"installed":[{"installed_on_request":true}],"keg_only":false}]}'
    fi
    ;;
  'info '*) printf '%s\\n' '{"formulae":[{"installed":[{"installed_on_request":true}],"keg_only":false,"linked_keg":"1.0"}]}' ;;
  list) printf '%s\\n' $BREW_FORMULAS ;;
  'list --cask') printf '%s\\n' $BREW_CASKS ;;
  'list --cask --versions '*) has "$BREW_CASKS" "$4" ;;
  'list --formula') printf '%s\\n' $BREW_FORMULAS ;;
  'list --formula --versions '*) has "$BREW_FORMULAS" "$4" ;;
esac
`;

const PACKAGE_TEST_TIMEOUT = 20_000;

const SKILL_ROOTS = [
	'.agents/skills',
	'.claude/skills',
	'.gemini/config/skills',
];

const SKILLS = globSync(['*/SKILL.md', '.*/SKILL.md'], {
	cwd: join(REPOSITORY, 'skills'),
}).map((entry) => {
	const source = dirname(entry);

	return { name: source.replace(/^\.(?:domfiles-)?/, ''), source };
});

function normalizeSkillCount(output: string) {
	return output.replace(
		`Updated ${SKILLS.length * SKILL_ROOTS.length} skill links`,
		'Updated <count> skill links'
	);
}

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

	// Log unexpected calls to `curl` and `vim` without downloading files or
	// opening the editor.
	for (const command of [
		'chsh',
		'curl',
		'defaults',
		'fish',
		'node',
		'pnpm',
		'sudo',
		'vim',
	]) {
		await writeExecutable(
			join(stubs, command),
			`#!/bin/sh\nprintf '${command} %s\\n' "$*" >> "$COMMAND_LOG"\nif [ "$*" = "completion fish" ]; then printf 'complete\\n'; fi\n`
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
			PATH: `:${fixturePath(directory)}`,
		},
	};
}

async function createTailscaleKeg(directory: string) {
	const keg = join(directory, 'prefix/Cellar/tailscale/1.0');

	await mkdir(keg, { recursive: true });
	await symlink(keg, join(directory, 'prefix/tailscale'));
}

test.each([
	{ kind: 'valid', contents: '/tmp/project|1|1\n', preserved: false },
	{ kind: 'purged', contents: '\n', preserved: false },
	{ kind: 'mixed', contents: '/tmp/project|1|1\nkeep\n', preserved: true },
	{ kind: 'custom', contents: '/tmp/project|1|1\n', preserved: true },
])(
	'retires Fisher with a $kind database on the next Fish startup',
	async ({ contents, kind, preserved }) => {
		await using directory = await createTestDirectory();
		const { checkout, env } = await createPackageFixture(directory.path);
		const home = join(directory.path, 'home');
		const config = join(checkout, 'home/.config');
		const fish = join(config, 'fish');
		const snippets = join(fish, 'conf.d');
		const functions = join(fish, 'functions');
		const dataHome = join(home, 'data home');
		const data = join(dataHome, 'z/data');
		const binary = execFileSync('sh', ['-c', 'command -v fish'], {
			encoding: 'utf8',
		}).trim();
		const runFish = (script: string) =>
			execFileSync(binary, ['--command', script], {
				env: {
					HOME: home,
					PATH: fixturePath(directory.path),
					XDG_CONFIG_HOME: config,
					XDG_DATA_HOME: dataHome,
				},
				encoding: 'utf8',
			});
		await mkdir(snippets, { recursive: true });
		await mkdir(functions, { recursive: true });
		await mkdir(dirname(data), { recursive: true });
		await writeFile(data, contents);
		await writeFile(
			join(snippets, 'z.fish'),
			'function __z_on_variable_pwd --on-variable PWD\nend\n'
		);
		await writeFile(
			join(functions, '__z.fish'),
			'function __z -d plugin\nend\n'
		);
		await writeFile(join(functions, 'other.fish'), 'function other\nend\n');
		await writeFile(join(fish, 'path.fish'), '');

		for (const name of ['config.fish', 'retire-fisher.fish']) {
			await copyFile(
				join(REPOSITORY, 'home/.config/fish', name),
				join(fish, name)
			);
		}

		runFish(`
			set -U _fisher_plugins jethrokuan/z other/plugin
			set -U _fisher_jethrokuan_2F_z_files file
			set -U Z_DATA_DIR "$XDG_DATA_HOME/z"
			set -U Z_DATA "$Z_DATA_DIR/${kind === 'custom' ? 'other' : 'data'}"
			set -U Z_CMD z
			set -U ZO_CMD zo
			set -U Z_EXCLUDE foo
			set -U keep_me bar
		`);

		expect(runFish('set -qU Z_DATA; and echo active')).toBe('active\n');

		const sync = async (formulas: string) =>
			runCommand(directory.path, 'domfiles', ['sync', 'migrate'], {
				...env,
				BREW_FORMULAS: formulas,
			});
		const first = await sync('fisher');

		expect(first.status).toBe(0);
		expect(first.commands).toContain('brew uninstall fisher');
		expect(first.stdout).toContain('before changing directories');
		expect(first.stdout).toContain('exec fish');
		await expect(readdir(functions)).resolves.toStrictEqual(['other.fish']);
		expect(existsSync(snippets)).toBe(false);

		await mkdir(snippets);
		const unrelated = join(snippets, 'z.fish');
		await writeFile(unrelated, 'set -g unrelated yes\n');
		const check =
			'set -qU Z_DATA; and exit 1; echo $_fisher_plugins $keep_me';

		expect(runFish(check)).toBe('other/plugin bar\n');
		expect(existsSync(data)).toBe(preserved);

		const second = await sync('');

		expect(second.status).toBe(0);
		expect(second.stdout).not.toContain('exec fish');
		expect(existsSync(unrelated)).toBe(true);
		expect(runFish(check)).toBe('other/plugin bar\n');
		expect(existsSync(data)).toBe(preserved);
	}
);

test(
	'refreshes links without `brew update` in a core sync with no missing packages',
	{ timeout: PACKAGE_TEST_TIMEOUT },
	async () => {
		await using directory = await createTestDirectory();
		const { checkout, env } = await createPackageFixture(directory.path);
		const skills = join(directory.path, 'home/.agents/skills');
		const lockfile = join(directory.path, 'home/.agents/.skill-lock.json');
		const plugin = join(directory.path, 'home/.vim/plugged/vim-rsi');
		const expectedNames = SKILLS.map(({ name }) => name).toSorted();

		await mkdir(plugin, { recursive: true });
		await mkdir(skills, { recursive: true });
		await symlink(join(checkout, 'skills/prose'), join(skills, 'prose'));
		await writeFile(lockfile, '{"skills":{}}');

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

		for (const root of SKILL_ROOTS) {
			const path = join(directory.path, 'home', root);
			const names = await readdir(path);

			expect(names.toSorted()).toStrictEqual(expectedNames);

			for (const { name, source } of SKILLS) {
				await expect(readlink(join(path, name))).resolves.toBe(
					join(checkout, 'skills', source)
				);
			}
		}

		expect(result.commands).toMatchInlineSnapshot(`
			"brew --version
			brew list --formula
			brew list --cask
			pnpm --dir <directory>/domfiles --loglevel=error install --frozen-lockfile
			"
		`);
		expect(normalizeSkillCount(result.stdout)).toMatchInlineSnapshot(`
			"
			domfiles sync --core · <host>

			Repository
			  – Skipped the repository update on branch \`foo\`

			Home directory
			  ✓ Removed one retired skill link
			  ✓ Removed ~/.agents/.skill-lock.json
			  ✓ Linked ~/.claude/settings.json
			  ✓ Linked ~/.config
			  ✓ Linked ~/.curlrc
			  ✓ Linked ~/.local/bin
			  ✓ Linked ~/.vimrc
			  ✓ Linked ~/.agents/GLOBAL.md
			  ✓ Linked ~/.claude/CLAUDE.md
			  ✓ Linked ~/.codex/AGENTS.md
			  ✓ Linked ~/.gemini/AGENTS.md
			  ✓ Updated <count> skill links

			Packages
			  ✓ All required packages are present

			✓ Sync complete · <time>
			"
		`);
		expect(result.stderr).toMatchInlineSnapshot(`
			"  $ pnpm --dir <directory>/domfiles --loglevel=error install --frozen-lockfile
			"
		`);
		await expect(lstat(join(skills, 'prose'))).rejects.toMatchObject({
			code: 'ENOENT',
		});
		await expect(lstat(lockfile)).rejects.toMatchObject({ code: 'ENOENT' });
		await expect(readdir(plugin)).resolves.toStrictEqual([]);
	}
);

test(
	'keeps links that already point at their source and replaces other links',
	{ timeout: PACKAGE_TEST_TIMEOUT },
	async () => {
		await using directory = await createTestDirectory();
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
		await using directory = await createTestDirectory();
		const { env } = await createPackageFixture(directory.path);
		const missing = new Set([
			'codex',
			'fd',
			'git',
			'jq',
			'pnpm',
			't3-code@nightly',
			'tailscale',
			'vim',
		]);

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			{
				...env,
				BREW_CASKS: [
					...CASKS.filter((cask) => !missing.has(cask)),
					't3-code',
				].join(' '),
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
			brew list --cask --versions t3-code@nightly
			brew install --quiet t3-code@nightly --adopt --cask
			brew list --formula --versions tailscale
			brew install --quiet tailscale
			brew info tailscale --json=v2
			brew --cellar tailscale
			pnpm --dir <directory>/domfiles --loglevel=error install --frozen-lockfile
			"
		`);
		expect(normalizeSkillCount(result.stdout)).toMatchInlineSnapshot(`
			"
			domfiles sync --core · <host>

			Repository
			  – Skipped the repository update on branch \`foo\`

			Home directory
			  ✓ Linked ~/.claude/settings.json
			  ✓ Linked ~/.config
			  ✓ Linked ~/.curlrc
			  ✓ Linked ~/.local/bin
			  ✓ Linked ~/.vimrc
			  ✓ Linked ~/.agents/GLOBAL.md
			  ✓ Linked ~/.claude/CLAUDE.md
			  ✓ Linked ~/.codex/AGENTS.md
			  ✓ Linked ~/.gemini/AGENTS.md
			  ✓ Updated <count> skill links

			Packages
			  ✓ Installed \`git\`
			  ✓ Linked ~/.local/bin/git-diff-highlight
			  ✓ Installed \`pnpm\`
			  ✓ Installed \`codex\`
			  ✓ Installed \`fd\`
			  ✓ Installed \`jq\`
			  ✓ Installed \`vim\`
			  ✓ Installed \`t3-code@nightly\`
			  ✓ Installed \`tailscale\`
			  ▴ Failed to set up Tailscale
			  ✓ All required packages are present

			▴ Sync complete with 1 warning · <time>

			Next steps
			  1. Resolve the package issue, then retry installation:

			domfiles sync install

			"
		`);
		expect(result.stderr).toMatchInlineSnapshot(`
			"  $ brew update --quiet
			  $ brew install --quiet git
			  $ brew install --quiet pnpm
			  $ brew install --quiet codex --cask
			  $ brew install --quiet fd
			  $ brew install --quiet jq
			  $ brew install --quiet vim
			  $ brew install --quiet t3-code@nightly --adopt --cask
			  $ brew install --quiet tailscale
			realpath: <directory>/prefix/Cellar/tailscale: No such file or directory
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
		await using directory = await createTestDirectory();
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
			brew info --json=v2 --installed
			brew --prefix git
			pnpm completion fish
			pnpm config set --global macosBackup --json {"excludeModulesDir":true,"excludeStoreDir":true}
			hook jq full
			brew --cellar tailscale
			pnpm --dir <directory>/domfiles --loglevel=error install --frozen-lockfile
			brew --prefix
			"
		`);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			domfiles sync install · <host>

			Packages
			  ✓ Linked ~/.local/bin/git-diff-highlight
			  ✓ Updated pnpm completions for Fish
			  ▴ Failed to set up Tailscale
			  ✓ All required packages are present
			  – Skipped changing the login shell in this non-interactive run

			▴ Sync complete with 1 warning · <time>

			Next steps
			  1. Resolve the package issue, then retry installation:

			domfiles sync install

			"
		`);
		expect(result.stderr).toMatchInlineSnapshot(`
			"  $ brew analytics off
			  $ brew update --quiet
			  $ brew upgrade --overwrite
			realpath: <directory>/prefix/Cellar/tailscale: No such file or directory
			  $ pnpm --dir <directory>/domfiles --loglevel=error install --frozen-lockfile
			"
		`);
	}
);

test(
	'skips the frozen `pnpm` install for a dirty checkout during a core sync',
	{ timeout: PACKAGE_TEST_TIMEOUT },
	async () => {
		await using directory = await createTestDirectory();
		const { checkout, env } = await createPackageFixture(directory.path);

		await appendFile(
			join(checkout, 'home/.local/bin/domfiles-doctor'),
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
		expect(normalizeSkillCount(result.stdout)).toMatchInlineSnapshot(`
			"
			domfiles sync --core · <host>

			Repository
			  – Skipped the repository update on branch \`foo\`

			Home directory
			  ✓ Linked ~/.claude/settings.json
			  ✓ Linked ~/.config
			  ✓ Linked ~/.curlrc
			  ✓ Linked ~/.local/bin
			  ✓ Linked ~/.vimrc
			  ✓ Linked ~/.agents/GLOBAL.md
			  ✓ Linked ~/.claude/CLAUDE.md
			  ✓ Linked ~/.codex/AGENTS.md
			  ✓ Linked ~/.gemini/AGENTS.md
			  ✓ Updated <count> skill links

			Packages
			  ✓ All required packages are present
			  – Skipped \`pnpm install\` because the checkout has uncommitted changes

			✓ Sync complete · <time>
			"
		`);
		expect(result.stderr).toMatchInlineSnapshot(`""`);
	}
);

test(
	'stops a core sync before hooks when a package fails to install',
	{ timeout: PACKAGE_TEST_TIMEOUT },
	async () => {
		await using directory = await createTestDirectory();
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
		expect(normalizeSkillCount(result.stdout)).toMatchInlineSnapshot(`
			"
			domfiles sync --core · <host>

			Repository
			  – Skipped the repository update on branch \`foo\`

			Home directory
			  ✓ Linked ~/.claude/settings.json
			  ✓ Linked ~/.config
			  ✓ Linked ~/.curlrc
			  ✓ Linked ~/.local/bin
			  ✓ Linked ~/.vimrc
			  ✓ Linked ~/.agents/GLOBAL.md
			  ✓ Linked ~/.claude/CLAUDE.md
			  ✓ Linked ~/.codex/AGENTS.md
			  ✓ Linked ~/.gemini/AGENTS.md
			  ✓ Updated <count> skill links

			Packages

			× Sync failed · <time>
			  Changes applied · Home directory

			Next steps
			  1. Resolve the error, then retry the sync:

			domfiles sync --core

			"
		`);
		expect(result.stderr).toMatchInlineSnapshot(`
			"  $ brew update --quiet
			  $ brew install --quiet git
			  × Failed to install \`git\`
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
		await using directory = await createTestDirectory();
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
			brew info --json=v2 --installed
			brew --prefix git
			pnpm completion fish
			pnpm config set --global macosBackup --json {"excludeModulesDir":true,"excludeStoreDir":true}
			hook jq full
			brew --cellar tailscale
			brew --prefix tailscale
			pnpm --dir <directory>/domfiles --loglevel=error install --frozen-lockfile
			brew --prefix
			"
		`);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			domfiles sync install · <host>

			Packages
			  ✓ Linked ~/.local/bin/git-diff-highlight
			  ✓ Updated pnpm completions for Fish
			  – Skipped Tailscale setup because this SSH session may depend on it
			  ✓ All required packages are present
			  – Skipped changing the login shell in this non-interactive run

			✓ Sync complete · <time>
			"
		`);
		expect(result.stderr).toMatchInlineSnapshot(`
			"  $ brew analytics off
			  $ brew update --quiet
			  $ brew upgrade --overwrite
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
		await using directory = await createTestDirectory();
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
			brew info --json=v2 --installed
			brew --prefix git
			pnpm completion fish
			pnpm config set --global macosBackup --json {"excludeModulesDir":true,"excludeStoreDir":true}
			hook jq full
			brew --cellar tailscale
			brew --prefix tailscale
			pnpm --dir <directory>/domfiles --loglevel=error install --frozen-lockfile
			brew --prefix
			"
		`);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			domfiles sync install · <host>

			Packages
			  ✓ Linked ~/.local/bin/git-diff-highlight
			  ✓ Updated pnpm completions for Fish
			  – Skipped Tailscale setup in this non-interactive run
			  ✓ All required packages are present
			  – Skipped changing the login shell in this non-interactive run

			✓ Sync complete · <time>
			"
		`);
		expect(result.stderr).toMatchInlineSnapshot(`
			"  $ brew analytics off
			  $ brew update --quiet
			  $ brew upgrade --overwrite
			  $ pnpm --dir <directory>/domfiles --loglevel=error install --frozen-lockfile
			"
		`);
	}
);

test(
	'repairs only the link whose target gained a trailing newline',
	{ timeout: PACKAGE_TEST_TIMEOUT },
	async () => {
		await using directory = await createTestDirectory();
		const { checkout, env } = await createPackageFixture(directory.path);
		const log = join(directory.path, 'commands.log');
		const link = join(directory.path, 'home/.claude/skills/cli-design');
		const run = async () =>
			runCommand(directory.path, 'domfiles', ['sync', '--core'], {
				...env,
				BREW_CASKS: CASKS.join(' '),
				BREW_FORMULAS: FORMULAS.join(' '),
			});

		const first = await run();

		expect(first.status).toBe(0);

		const target = await readlink(link);

		expect(target).toBe(join(checkout, 'skills/.domfiles-cli-design'));

		await writeFile(log, '');

		const second = await run();

		expect(second.status).toBe(0);
		expect(second.stdout).toMatchInlineSnapshot(`
		"
		domfiles sync --core · <host>

		Repository
		  – Skipped the repository update on branch \`foo\`

		Packages
		  ✓ All required packages are present

		✓ Sync complete · <time>
		"
	`);
		expect(second.commands).toBe(first.commands);

		await rm(link);
		await symlink(`${target}\n`, link);

		const repaired = await run();

		expect(repaired.status).toBe(0);
		expect(repaired.stdout).toMatchInlineSnapshot(`
		"
		domfiles sync --core · <host>

		Repository
		  – Skipped the repository update on branch \`foo\`

		Home directory
		  ✓ Linked ~/.claude/skills/cli-design

		Packages
		  ✓ All required packages are present

		✓ Sync complete · <time>
		"
	`);
		await expect(readlink(link)).resolves.toBe(target);
	}
);

test.each([
	['the inventory is unavailable', '1'],
	['a receipt needs repair', '0'],
])(
	'marks Fish as installed on request and links it when %s',
	{ timeout: PACKAGE_TEST_TIMEOUT },
	async (_, fail) => {
		await using directory = await createTestDirectory();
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
				BREW_INFO_FAIL: fail,
				BREW_REPAIR: '1',
			}
		);

		expect(result.status).toBe(0);
		expect(
			result.commands
				.split('\n')
				.filter((command) =>
					/^brew (?:install|link|tab) /.test(command)
				)
		).toStrictEqual([
			'brew tab --formula --installed-on-request fish',
			'brew link --quiet --overwrite --force fish',
		]);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			domfiles sync install · <host>

			Packages
			  ✓ Marked \`fish\` as installed on request
			  ✓ Linked \`fish\`
			  ✓ Linked ~/.local/bin/git-diff-highlight
			  ✓ Updated pnpm completions for Fish
			  – Skipped Tailscale setup in this non-interactive run
			  ✓ All required packages are present
			  – Skipped changing the login shell in this non-interactive run

			✓ Sync complete · <time>
			"
		`);
	}
);

test(
	'preserves the old file when `pnpm` writes partial output and fails',
	{ timeout: PACKAGE_TEST_TIMEOUT },
	async () => {
		await using directory = await createTestDirectory();
		const { checkout, env } = await createPackageFixture(directory.path);
		const folder = join(checkout, 'home/.config/fish/completions');
		const file = join(folder, 'pnpm.fish');
		await mkdir(folder, { recursive: true });
		await writeFile(file, 'previous\n');
		await writeExecutable(
			join(directory.path, 'stubs', 'pnpm'),
			"#!/bin/sh\nprintf 'partial\\n'\nexit 1\n"
		);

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

		expect(result.status).toBe(1);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			domfiles sync install · <host>

			Packages
			  ✓ Linked ~/.local/bin/git-diff-highlight

			× Sync failed · <time>
			  Changes applied · Packages

			Next steps
			  1. Resolve the error, then retry the sync:

			domfiles sync install

			"
		`);
		expect(result.stderr).toMatchInlineSnapshot(`
			"  $ brew analytics off
			  $ brew update --quiet
			  $ brew upgrade --overwrite
			  × Failed to generate <directory>/domfiles/home/.config/fish/completions/pnpm.fish
			"
		`);
		await expect(readFile(file, 'utf8')).resolves.toBe('previous\n');
		await expect(readdir(folder)).resolves.toStrictEqual(['pnpm.fish']);
	}
);

test(
	'shows the Fish completion command in CI',
	{ timeout: PACKAGE_TEST_TIMEOUT },
	async () => {
		await using directory = await createTestDirectory();
		const { env } = await createPackageFixture(directory.path);

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', 'install'],
			{
				...env,
				BREW_FORMULAS: FORMULAS.join(' '),
				CI: '1',
			}
		);

		expect(result.status).toBe(0);
		expect(result.stderr).toMatchInlineSnapshot(`
			"  $ brew analytics off
			  $ brew --version
			$ mkdir -p ~/.local/bin
			$ chmod 700 ~/.local/bin
			$ ln -s <directory>/prefix/git/share/git-core/contrib/diff-highlight/diff-highlight ~/.local/bin/git-diff-highlight
			$ mkdir -p <directory>/domfiles/home/.config/fish/completions
			$ chmod 700 <directory>/domfiles/home/.config/fish/completions
			  $ pnpm completion fish
			$ pnpm config set --global macosBackup --json '{"excludeModulesDir":true,"excludeStoreDir":true}'
			  $ pnpm --dir <directory>/domfiles --loglevel=error install --frozen-lockfile
			"
		`);
	}
);

test.each([
	{
		label: 'skips `brew tab` when the active receipt marks Tailscale as requested',
		requested: true,
		tab: false,
	},
	{
		label: 'marks Tailscale as requested when its active receipt says it was a dependency',
		requested: false,
		tab: true,
	},
	{
		label: 'runs `brew tab` without reporting a change when the active receipt is missing',
		requested: undefined,
		tab: true,
	},
])('$label', { timeout: PACKAGE_TEST_TIMEOUT }, async ({ requested, tab }) => {
	await using directory = await createTestDirectory();
	const { env } = await createPackageFixture(directory.path);
	await createTailscaleKeg(directory.path);

	if (requested !== undefined) {
		await writeFile(
			join(directory.path, 'prefix/tailscale/INSTALL_RECEIPT.json'),
			JSON.stringify({ installed_on_request: requested })
		);
	}

	const result = await runCommand(
		directory.path,
		'domfiles',
		['sync', 'install'],
		{
			...env,
			BREW_CASKS: CASKS.join(' '),
			BREW_FORMULAS: FORMULAS.join(' '),
			BREW_MIXED: '1',
		}
	);

	expect(result.status).toBe(0);
	expect(
		result.commands
			.split('\n')
			.filter((command) => /^brew (?:info|list|tab) /.test(command))
	).toStrictEqual([
		'brew info --json=v2 --installed',
		...(tab ? ['brew tab --formula --installed-on-request tailscale'] : []),
	]);
	expect(
		result.stdout.includes('Marked `tailscale` as installed on request')
	).toBe(requested === false);
});

test(
	'checks the active receipt when the bulk inventory fails',
	{ timeout: PACKAGE_TEST_TIMEOUT },
	async () => {
		await using directory = await createTestDirectory();
		const { env } = await createPackageFixture(directory.path);
		await createTailscaleKeg(directory.path);
		await writeFile(
			join(directory.path, 'prefix/tailscale/INSTALL_RECEIPT.json'),
			'{"installed_on_request":true}'
		);

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', 'install'],
			{
				...env,
				BREW_CASKS: CASKS.join(' '),
				BREW_FORMULAS: FORMULAS.join(' '),
				BREW_INFO_FAIL: '1',
				BREW_MIXED: '1',
			}
		);

		expect(result.status).toBe(0);
		expect(result.commands).toContain(
			'brew info tailscale --json=v2\nbrew --prefix tailscale\n'
		);
		expect(result.commands).not.toContain('brew tab');
		expect(result.stdout).not.toContain('Marked `tailscale`');
	}
);

test(
	'suggests a repair when Homebrew’s Tailscale link is unreadable',
	{ timeout: PACKAGE_TEST_TIMEOUT },
	async () => {
		await using directory = await createTestDirectory();
		const { env } = await createPackageFixture(directory.path);
		const stubs = join(directory.path, 'stubs');
		const link = join(directory.path, 'prefix/opt/tailscale');
		await createTailscaleKeg(directory.path);
		await mkdir(join(directory.path, 'prefix/opt'));
		await symlink('../tailscale', link);

		for (const command of ['readlink', 'realpath']) {
			await writeExecutable(
				join(stubs, command),
				`#!/bin/sh
if [ "$1" = "$TAILSCALE_PREFIX" ]; then exit 1; fi
command -p ${command} "$@"
`
			);
		}

		await writeExecutable(
			join(stubs, 'stat'),
			`#!/bin/sh
if [ "$3" = "$TAILSCALE_PREFIX" ]; then printf 'root:admin:lrwx-----T\\n'; else command -p stat "$@"; fi
`
		);

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', 'install'],
			{
				...env,
				BREW_CASKS: CASKS.join(' '),
				BREW_FORMULAS: FORMULAS.join(' '),
				TAILSCALE_PREFIX: link,
			}
		);

		expect(result.status).toBe(0);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			domfiles sync install · <host>

			Packages
			  ✓ Linked ~/.local/bin/git-diff-highlight
			  ✓ Updated pnpm completions for Fish
			  ▴ Failed to read the Tailscale link at \`<directory>/prefix/opt/tailscale\`
			  ✓ All required packages are present
			  – Skipped changing the login shell in this non-interactive run

			▴ Sync complete with 1 warning · <time>

			Next steps
			  1. Let administrators read the affected Tailscale links:

			sudo chmod -h g+r <directory>/prefix/opt/tailscale

			  2. Retry Tailscale setup:

			domfiles sync install

			"
		`);
		expect(result.commands).not.toContain('sudo');
	}
);
