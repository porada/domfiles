import {
	appendFile,
	chmod,
	copyFile,
	lstat,
	mkdir,
	readdir,
	readFile,
	realpath,
	rm,
	symlink,
	writeFile,
} from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import {
	CASKS,
	createFixture,
	createTestDirectory,
	fixturePath,
	FORMULAS,
	IS_ROOT,
	readUpdateId,
	REPOSITORY,
	runCommand,
	writeExecutable,
} from './fixtures.ts';

const TIMEOUT = 20_000;

async function createDoctorFixture(directory: string) {
	await createFixture(directory);
	const root = await realpath(directory);
	const checkout = join(root, 'domfiles');
	const home = join(directory, 'home');
	const stubs = join(root, 'stubs');
	const prefix = join(root, 'prefix');
	const config = join(checkout, 'home/.config');
	const env = {
		PATH: `${fixturePath(root)}:${home}/.local/bin`,
		PREFIX: prefix,
	};

	for (const module of ['environment', 'sync/setup']) {
		const path = join('home/.local/share/domfiles', module);
		await copyFile(join(REPOSITORY, path), join(checkout, path));
	}

	for (const folder of [
		'.agents',
		'home/.claude',
		'home/.config/fish',
		'home/.config/git',
		'home/.config/npm',
	]) {
		await mkdir(join(checkout, folder), { recursive: true });
	}

	for (const file of [
		'.agents/ANTIGRAVITY.md',
		'.agents/GLOBAL.md',
		'home/.claude/settings.json',
		'home/.curlrc',
		'home/.vimrc',
	]) {
		await writeFile(join(checkout, file), '');
	}

	for (const name of await readdir(join(REPOSITORY, 'skills'))) {
		await mkdir(join(checkout, 'skills', name), { recursive: true });
	}

	await mkdir(join(home, '.ssh'));
	await writeFile(join(home, '.ssh/id_ed25519'), 'fixture');
	await writeFile(
		join(home, '.ssh/id_ed25519.pub'),
		'fixture public example'
	);

	await writeExecutable(
		join(stubs, 'git'),
		`#!/bin/sh
case "$*" in
 --version) echo 'git version 2.54.0' ;;
 'config --global --get user.email') [ "$NO_EMAIL" != 1 ] || exit 1; echo foo@example.com ;;
 *' rev-parse HEAD') echo 0123456789abcdef0123456789abcdef01234567 ;;
 *' rev-parse --short HEAD') echo 0123456 ;;
 *' symbolic-ref --quiet HEAD') echo "refs/heads/\${BRANCH-master}" ;;
 *' remote get-url origin' | *' rev-parse --show-toplevel') echo . ;;
 *' ls-files -v '*) echo "$SKIPPED" ;;
 *' --diff-filter=U --') exit "\${CONFLICT_STATUS-0}" ;;
 *' diff --quiet') exit "\${DIRTY-0}" ;;
 *' diff '*) exit 0 ;;
 *) echo "Unexpected git $*" >> "$COMMAND_LOG"; exit 1 ;;
esac
`
	);
	await writeExecutable(
		join(stubs, 'brew'),
		`#!/bin/sh
printf 'brew %s\\n' "$*" >> "$COMMAND_LOG"
case "$*" in
 --version) echo 'Homebrew 5.1.0' ;;
 --prefix) echo "$PREFIX" ;;
 'list --formula') [ "$FAIL_LIST" != 1 ] || exit 1; printf '%s\\n' ${FORMULAS.join(' ')} ;;
 'list --cask') printf '%s\\n' ${CASKS.join(' ')} | grep -vx "\${MISSING_CASK-}" ;;
 *) exit 1 ;;
esac
`
	);
	await writeExecutable(
		join(stubs, 'fish'),
		`#!/bin/sh
case "$1" in
 --version) echo 'fish, version 4.5.0' ;;
 --command | --no-config) [ "$NO_FISHER" != 1 ] || exit 1; echo 'fisher version 4.4.5' ;;
 *) exit 1 ;;
esac
`
	);

	for (const [command, version] of [
		['jq', 'jq-1.8.1'],
		['node', 'v26.4.0'],
		['pnpm', '11.0.0'],
	] as const) {
		await writeExecutable(
			join(stubs, command),
			`#!/bin/sh
if [ "$1" = --version ]; then
  [ "$NO_VERSION" != '${command}' ] || exit 1
  echo '${version}'
  exit
fi
PATH="\${PATH#*:}"
exec ${command} "$@"
`
		);
	}

	await writeExecutable(
		join(stubs, 'getent'),
		`#!/bin/sh
[ "$FAIL_ACCOUNT" != 1 ] || exit 1
echo "foo:x:1:1:foo:/home/foo:\${LOGIN_SHELL-$PREFIX/bin/fish}"
`
	);
	await writeExecutable(
		join(stubs, 'uname'),
		`#!/bin/sh
echo "\${SYSTEM-Linux}"
`
	);
	await writeExecutable(
		join(stubs, 'stat'),
		`#!/bin/sh
case "$2" in
 '%Su:%Sg:%Sp') echo root:admin:lrwx-----T ;;
 '%Su:%Sg') echo "\${BIN_OWNER-root:admin}" ;;
 '%Lp' | '%a') command -p stat ${process.platform === 'darwin' ? "-Lf '%Lp'" : "-Lc '%a'"} "$3" ;;
 *) command -p stat "$@" ;;
esac
`
	);
	await writeExecutable(
		join(stubs, 'readlink'),
		`#!/bin/sh
case "$1" in
 "$PREFIX/opt/tailscale" | "$PREFIX/var/homebrew/linked/tailscale")
   if [ "$UNREADABLE" = 1 ]; then exit 1; fi ;;
esac
command -p readlink "$@"
`
	);
	await writeExecutable(
		join(stubs, 'launchctl'),
		`#!/bin/sh
[ "$*" = 'print system/sh.brew.tailscale' ] || exit 1
echo "  state = \${SERVICE-running}"
`
	);
	await writeExecutable(
		join(stubs, 'sudo'),
		`#!/bin/sh
echo sudo >> "$COMMAND_LOG"
exit 1
`
	);

	await mkdir(join(prefix, 'opt'), { recursive: true });
	await symlink(stubs, join(prefix, 'bin'));

	for (const name of FORMULAS) {
		const keg = join(prefix, 'Cellar', name, '1');
		await mkdir(join(keg, 'bin'), { recursive: true });
		await symlink(keg, join(prefix, 'opt', name));
	}

	const bin = join(prefix, 'Cellar/tailscale/1/bin');
	await mkdir(join(prefix, 'var/homebrew/linked'), { recursive: true });
	await symlink(
		join(prefix, 'Cellar/tailscale/1'),
		join(prefix, 'var/homebrew/linked/tailscale')
	);
	await writeExecutable(
		join(bin, 'tailscale'),
		`#!/bin/sh
case "$*" in
 'version --daemon --json') printf '{"long":"1.106.5-t1","daemonLong":"%s"}\\n' "\${DAEMON-1.106.5-t1}" ;;
 version) echo '1.106.5' ;;
 *) exit 1 ;;
esac
`
	);

	// Establish the baseline with the real setup stage in the disposable home.
	const setup = await runCommand(
		directory,
		'domfiles',
		['sync', 'setup'],
		env
	);

	if (setup.status !== 0) {
		throw new Error(setup.stdout + setup.stderr);
	}

	await writeFile(join(directory, 'commands.log'), '');
	return { bin, checkout, config, env, home, prefix, root };
}

test.each([
	{
		errors: 0,
		label: 'shows the same tool versions in `doctor` and `sync` when all checks pass',
	},
	{
		errors: 1,
		label: 'fails `doctor` but only warns in `sync` when the SSH key pair is missing',
	},
	{
		errors: 3,
		label: 'reports a missing `~/.local/bin` entry, Fisher, and SSH keys in both commands',
	},
])('$label', { timeout: TIMEOUT }, async ({ errors }) => {
	await using directory = await createTestDirectory();
	const { env, home, root } = await createDoctorFixture(directory.path);

	if (errors !== 0) {
		await rm(join(home, '.ssh/id_ed25519'));
	}

	const options =
		errors === 3
			? { ...env, PATH: fixturePath(root), NO_FISHER: '1' }
			: env;

	const doctor = await runCommand(
		directory.path,
		'domfiles',
		['doctor'],
		options
	);
	const sync = await runCommand(directory.path, 'domfiles', ['sync'], {
		...options,
		BRANCH: 'test',
	});

	expect(doctor.status).toBe(errors === 0 ? 0 : 1);
	expect(doctor.stdout).toMatchSnapshot();
	expect(doctor.stderr).toBe('');
	expect(sync.status).toBe(0);
	expect(
		sync.stdout.slice(sync.stdout.indexOf('Environment'))
	).toMatchSnapshot();
	expect(sync.stderr).toBe('');
});

test.each([
	{
		label: 'reports Git conflicts and a missing email address separately',
		status: '1',
	},
	{
		label: 'reports a failed conflict check and a missing email address separately',
		status: '128',
	},
])('$label', { timeout: TIMEOUT }, async ({ status }) => {
	await using directory = await createTestDirectory();
	const { env } = await createDoctorFixture(directory.path);

	const result = await runCommand(directory.path, 'domfiles', ['doctor'], {
		...env,
		CONFLICT_STATUS: status,
		NO_EMAIL: '1',
	});

	expect(result.status).toBe(1);
	expect(result.stdout).toMatchSnapshot();
	expect(result.stderr).toBe('');
});

test(
	'explains why sync would skip the repository update and `pnpm install`',
	{ timeout: TIMEOUT },
	async () => {
		await using directory = await createTestDirectory();
		const { env } = await createDoctorFixture(directory.path);

		const result = await runCommand(
			directory.path,
			'domfiles',
			['doctor'],
			{ ...env, BRANCH: 'work', DIRTY: '1' }
		);

		expect(result.status).toBe(0);
		expect(result.stdout).toMatchSnapshot();
		expect(result.stderr).toBe('');
	}
);

test(
	'shows one version per line when two columns would overflow',
	{ timeout: TIMEOUT },
	async () => {
		await using directory = await createTestDirectory();
		const { checkout, env, root } = await createDoctorFixture(
			directory.path
		);
		const ui = join(checkout, 'home/.local/share/domfiles/ui');
		await appendFile(ui, '\nui_measure() { ui_width=40; }\n');
		await writeExecutable(
			join(root, 'stubs/pnpm'),
			"#!/bin/sh\necho '11.0.0-beta.20261213'\n"
		);

		const result = await runCommand(
			directory.path,
			'domfiles',
			['doctor'],
			env
		);

		expect(result.status).toBe(0);
		expect(result.stdout).toMatchSnapshot();
		expect(result.stderr).toBe('');
	}
);

test.each([
	{
		label: 'warns that the default shell check needs the Homebrew prefix',
		status: 1,
		value: '',
		variable: 'PREFIX',
	},
	{
		label: 'warns when the account lookup cannot identify the default shell',
		status: 0,
		value: '1',
		variable: 'FAIL_ACCOUNT',
	},
])('$label', { timeout: TIMEOUT }, async ({ status, value, variable }) => {
	await using directory = await createTestDirectory();
	const { env } = await createDoctorFixture(directory.path);

	const result = await runCommand(directory.path, 'domfiles', ['doctor'], {
		...env,
		[variable]: value,
	});

	expect(result.status).toBe(status);
	expect(result.stdout).toMatchSnapshot();
	expect(result.stderr).toBe('');
});

test(
	'warns when another `node` comes before Homebrew’s on `$PATH`',
	{ timeout: TIMEOUT },
	async () => {
		await using directory = await createTestDirectory();
		const { env, root } = await createDoctorFixture(directory.path);
		const other = join(root, 'other');
		await mkdir(other);
		await writeExecutable(
			join(other, 'node'),
			"#!/bin/sh\necho 'v22.1.0'\n"
		);

		const result = await runCommand(
			directory.path,
			'domfiles',
			['doctor'],
			{
				...env,
				BRANCH: 'work',
				PATH: `${other}:${env.PATH}`,
			}
		);

		expect(result.status).toBe(0);
		expect(result.stdout).toMatchSnapshot();
		expect(result.stderr).toBe('');
	}
);

test.each([
	{
		daemon: '1.106.5-t1',
		label: 'passes when Tailscale is running the installed build',
		service: 'running',
	},
	{
		daemon: '1.106.4-t2',
		label: 'shows the installed and running Tailscale versions when the service is outdated',
		service: 'running',
	},
	{
		daemon: '1.106.5-t1',
		label: 'warns when the Tailscale service is stopped',
		service: 'waiting',
	},
	{
		daemon: '1.106.5-t2',
		label: 'warns when Tailscale is running a different build of the same version',
		service: 'running',
	},
	{
		daemon: '',
		label: 'warns when the running Tailscale version is unknown',
		service: 'running',
	},
])('$label', { timeout: TIMEOUT }, async ({ daemon, service }) => {
	await using directory = await createTestDirectory();
	const { env } = await createDoctorFixture(directory.path);

	const result = await runCommand(directory.path, 'domfiles', ['doctor'], {
		...env,
		DAEMON: daemon,
		SERVICE: service,
		SYSTEM: 'Darwin',
	});

	expect(result.status).toBe(0);
	expect(result.stdout).toMatchSnapshot();
	expect(result.stderr).toBe('');
	expect(result.commands).toBe(
		'brew --prefix\nbrew list --formula\nbrew list --cask\nbrew --version\n'
	);
});

test.each([
	{ label: 'alongside the versions', width: 0 },
	{ label: 'beneath the versions', width: 40 },
])(
	'shows shell and service warnings $label with a single remedy',
	{ timeout: TIMEOUT },
	async ({ width }) => {
		await using directory = await createTestDirectory();
		const { checkout, env } = await createDoctorFixture(directory.path);
		const ui = join(checkout, 'home/.local/share/domfiles/ui');
		await appendFile(ui, `\nui_measure() { ui_width=${width}; }\n`);
		const options = {
			...env,
			DAEMON: '1.106.4-t2',
			LOGIN_SHELL: '/bin/zsh',
			SYSTEM: 'Darwin',
		};
		const doctor = await runCommand(
			directory.path,
			'domfiles',
			['doctor'],
			options
		);
		const sync = await runCommand(directory.path, 'domfiles', ['sync'], {
			...options,
			BRANCH: 'test',
		});

		expect(doctor.status).toBe(0);
		expect(doctor.stdout).toMatchSnapshot();
		expect(doctor.stderr).toBe('');
		expect(sync.status).toBe(0);
		expect(
			sync.stdout.slice(sync.stdout.indexOf('Environment'))
		).toMatchSnapshot();
		expect(sync.stderr).toBe('');
	}
);

test(
	'reports a `jq` error under Setup when `jq --version` fails',
	{ timeout: TIMEOUT },
	async () => {
		await using directory = await createTestDirectory();
		const { env } = await createDoctorFixture(directory.path);
		const result = await runCommand(
			directory.path,
			'domfiles',
			['doctor'],
			{
				...env,
				NO_VERSION: 'jq',
			}
		);

		expect(result.status).toBe(1);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			domfiles doctor · <host>
			  <directory>/domfiles · master · 0123456

			Setup
			  × Failed to run \`jq --version\`

			Environment
			  ✓ brew 5.1.0     ✓ fish 4.5.0    ✓ fisher 4.4.5    ✓ git 2.54.0
			  ✓ node 26.4.0    ✓ pnpm 11.0.0

			× Health check failed with 1 error

			Next steps
			  1. Install \`jq\` or restore it on \`$PATH\` before syncing

			"
		`);
		expect(result.stderr).toBe('');
	}
);

test.skipIf(IS_ROOT)(
	'counts an inaccessible Tailscale directory once without suggesting `sudo`',
	{ timeout: TIMEOUT },
	async () => {
		await using directory = await createTestDirectory();
		const { bin, env } = await createDoctorFixture(directory.path);
		await chmod(bin, 0);

		try {
			const result = await runCommand(
				directory.path,
				'domfiles',
				['doctor'],
				{
					...env,
					BIN_OWNER: 'user:staff',
					SYSTEM: 'Darwin',
				}
			);

			expect(result.status).toBe(1);
			expect(result.stdout).toMatchSnapshot();
			expect(result.stderr).toBe('');
		} finally {
			await chmod(bin, 0o755);
		}
	}
);

test.skipIf(IS_ROOT)(
	'suggests Tailscale permission repairs without applying them',
	{ timeout: TIMEOUT },
	async () => {
		await using directory = await createTestDirectory();
		const { bin, env } = await createDoctorFixture(directory.path);
		await chmod(bin, 0);
		const before = await lstat(bin);

		try {
			const result = await runCommand(
				directory.path,
				'domfiles',
				['doctor'],
				{
					...env,
					SYSTEM: 'Darwin',
					UNREADABLE: '1',
				}
			);

			expect(result.status).toBe(1);
			expect(result.stdout).toMatchInlineSnapshot(`
				"
				domfiles doctor · <host>
				  <directory>/domfiles · master · 0123456

				Setup
				  × Homebrew cannot read the Tailscale links

				Environment
				  ✓ brew       5.1.0
				  ✓ fish       4.5.0
				  ✓ fisher     4.4.5
				  ✓ git        2.54.0
				  ✓ node       26.4.0
				  ✓ pnpm       11.0.0
				  × tailscale  —        Cannot access <directory>/prefix/Cellar/tailscale/1/bin

				× Health check failed with 2 errors

				Next steps
				  1. Restore read access to the affected Tailscale links:

				sudo chmod -h g+r <directory>/prefix/opt/tailscale <directory>/prefix/var/homebrew/linked/tailscale

				  2. Restore access to the Tailscale binaries:

				sudo chmod -h g+rx <directory>/prefix/Cellar/tailscale/1/bin

				"
			`);
			expect(result.stderr).toBe('');
			expect(result.commands).not.toContain('sudo');

			const after = await lstat(bin);

			expect(after.mode).toBe(before.mode);
		} finally {
			await chmod(bin, 0o755);
		}
	}
);

test(
	'groups suggested repairs without changing local files or permissions',
	{ timeout: TIMEOUT },
	async () => {
		await using directory = await createTestDirectory();
		const { checkout, config, env, home, prefix } =
			await createDoctorFixture(directory.path);
		const conflict = join(home, '.vimrc');
		const marker = join(
			home,
			'.local/state/domfiles',
			`update-${await readUpdateId(checkout)}`
		);
		const signers = join(config, 'git/allowed_signers');
		const local = join(config, 'fish/local.fish');
		await rm(conflict);
		await writeFile(conflict, 'keep');
		await rm(join(home, '.agents/GLOBAL.md'));
		await rm(join(home, '.agents/skills/cli-design'));
		await symlink(
			join(home, '.config'),
			join(home, '.agents/skills/cli-design')
		);
		await writeFile(signers, 'stale');
		await chmod(local, 0o644);
		const before = await lstat(local);
		await writeFile(marker, 'pending');
		await rm(join(prefix, 'opt/git'));

		const result = await runCommand(
			directory.path,
			'domfiles',
			['doctor'],
			{
				...env,
				DIRTY: '1',
				LOGIN_SHELL: '/bin/sh',
				MISSING_CASK: 'codex',
				SKIPPED: 'h file',
			}
		);

		expect(result.status).toBe(1);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			domfiles doctor · <host>
			  <directory>/domfiles · master · 0123456

			Setup
			  ▴ A repository update is in progress or needs recovery
			  ▴ Files marked \`assume-unchanged\` prevent repository updates
			  – Sync skips \`pnpm install\` while tracked files have uncommitted changes
			  × A local file or directory occupies ~/.vimrc
			  × Missing link at ~/.agents/GLOBAL.md
			  × Incorrect or broken link at ~/.agents/skills/cli-design
			  × Expected mode 600 at <directory>/domfiles/home/.config/fish/local.fish · Found 644
			  × Git signers are out of date
			  × Missing or inaccessible Homebrew link at <directory>/prefix/opt/git
			  × Missing Homebrew package \`codex\`

			Environment
			  ✓ brew       5.1.0
			  ▴ fish       4.5.0    Default shell is /bin/sh
			  ✓ fisher     4.4.5
			  ✓ git        2.54.0
			  ✓ node       26.4.0
			  ✓ pnpm       11.0.0

			× Health check failed with 7 errors
			  3 warnings

			Next steps
			  1. Back up and move the conflicting files or directories before restoring links

			  2. Check the Homebrew installation and repair any broken links:

			brew doctor

			  3. Review local changes before clearing the \`assume-unchanged\` flags

			  4. Wait for any active sync to finish, then rerun the interrupted sync command

			  5. Restore local files and permissions and refresh Git signers:

			domfiles sync setup

			  6. Refresh managed links and install missing packages:

			domfiles sync --core

			  7. Make Fish the default shell:

			domfiles sync install

			"
		`);
		expect(result.stderr).toBe('');
		await expect(readFile(conflict, 'utf8')).resolves.toBe('keep');
		await expect(readFile(marker, 'utf8')).resolves.toBe('pending');
		await expect(readFile(signers, 'utf8')).resolves.toBe('stale');

		const after = await lstat(local);

		expect(after.mode).toBe(before.mode);
	}
);

test(
	'distinguishes an unreadable package list from missing packages',
	{ timeout: TIMEOUT },
	async () => {
		await using directory = await createTestDirectory();
		const { env } = await createDoctorFixture(directory.path);

		const result = await runCommand(
			directory.path,
			'domfiles',
			['doctor'],
			{
				...env,
				BRANCH: 'test',
				FAIL_LIST: '1',
			}
		);

		expect(result.status).toBe(1);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			domfiles doctor · <host>
			  <directory>/domfiles · test · 0123456

			Setup
			  – Sync updates the repository only on \`master\`
			  × Failed to read the Homebrew package list

			Environment
			  ✓ brew 5.1.0     ✓ fish 4.5.0    ✓ fisher 4.4.5    ✓ git 2.54.0
			  ✓ node 26.4.0    ✓ pnpm 11.0.0

			× Health check failed with 1 error

			Next steps
			  1. Check the Homebrew installation and repair any broken links:

			brew doctor

			"
		`);
		expect(result.stderr).toBe('');
	}
);
