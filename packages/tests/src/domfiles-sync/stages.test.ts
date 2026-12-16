import {
	appendFile,
	copyFile,
	lstat,
	mkdir,
	readdir,
	readFile,
	readlink,
	symlink,
	writeFile,
} from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import {
	createFixture,
	createTestDirectory,
	LOCK_WAITING_MESSAGE,
	readUpdateId,
	REPOSITORY,
	runCommand,
	startCommand,
	waitForLine,
	waitForOutput,
	writeExecutable,
} from './fixtures.ts';

const DEFAULTS_STUB = `#!/bin/sh
if [ "$1" = -currentHost ]; then
  shift
  prefix=host-
fi

file="$HOME/$prefix$2-$3"
case "$1" in
  read) sed '$d' "$file" ;;
  read-type) tail -n 1 "$file" ;;
  write)
    printf 'write %s\\n' "$3" >> "$COMMAND_LOG"
    if [ "$3" = "$FAIL_WRITE" ]; then exit 1; fi
    case "$4" in
      -bool)
        if [ "$5" = true ]; then value=1; else value=0; fi
        type=boolean
        ;;
      -int) value="$5"; type=integer ;;
      -string) value="$5"; type=string ;;
    esac
    printf '%s\\nType is %s\\n' "$value" "$type" > "$file"
    if [ "$3" = "$FAIL_AFTER_WRITE" ]; then exit 143; fi
    ;;
esac
`;

async function useStage(directory: string, name: string) {
	const module = join('home/.local/share/domfiles/sync', name);
	await copyFile(
		join(REPOSITORY, module),
		join(directory, 'domfiles', module)
	);
}

async function createMacFixture(directory: string) {
	await createFixture(directory);
	await useStage(directory, 'macos');

	const stubs = join(directory, 'stubs');
	const home = join(directory, 'home');
	const log = join(directory, 'commands.log');

	await writeExecutable(
		join(stubs, 'uname'),
		"#!/bin/sh\nprintf 'Darwin\\n'\n"
	);
	await writeExecutable(join(stubs, 'defaults'), DEFAULTS_STUB);
	await writeExecutable(join(stubs, 'stat'), "#!/bin/sh\nprintf '%s\\n' -\n");

	for (const command of ['chflags', 'pmset', 'sudo']) {
		await writeExecutable(
			join(stubs, command),
			`#!/bin/sh\nprintf '${command} %s\\n' "$*" >> "$COMMAND_LOG"\n`
		);
	}

	await writeExecutable(
		join(stubs, 'killall'),
		`#!/bin/sh
printf 'killall %s\\n' "$*" >> "$COMMAND_LOG"
[ "$1" != "$FAIL_RESTART" ]
`
	);

	await writeExecutable(
		join(stubs, 'pgrep'),
		`#!/bin/sh
[ "$4" != "$STOPPED_APP" ]
`
	);

	const sync = async ({
		failAfterWrite = '',
		failRestart = '',
		failWrite = '',
		stoppedApp = '',
	} = {}) => {
		await writeFile(log, '');
		return runCommand(directory, 'domfiles', ['sync', 'macos'], {
			CI: '1',
			FAIL_AFTER_WRITE: failAfterWrite,
			FAIL_RESTART: failRestart,
			FAIL_WRITE: failWrite,
			STOPPED_APP: stoppedApp,
		});
	};

	return { home, sync };
}

test(
	'restarts each app only for changes to its settings',
	{ timeout: 20000 },
	async () => {
		await using directory = await createTestDirectory();
		const { home, sync } = await createMacFixture(directory.path);
		const first = await sync();

		expect(first.status).toBe(0);
		expect(first.commands).toMatchInlineSnapshot(`
		"git -C <directory>/domfiles/home/.local/bin/../../.. rev-parse HEAD
		brew --version
		git -C <directory>/domfiles rev-parse HEAD
		write AppleKeyboardUIMode
		write NSAutomaticWindowAnimationsEnabled
		write DisableAllAnimations
		write AppleFontSmoothing
		write show-thumbnail
		write ShowLineMarks
		write tilesize
		write showhidden
		write ClockFontIdentifier
		write ClockFontWeight
		write AutoPlayVideoSetting
		write UserSetAutoPlayVideoSetting
		write InAppReviewEnabled
		write Quit When Finished
		killall Dock
		killall Finder
		killall SystemUIServer
		"
	`);
		await expect(
			readFile(join(home, 'host--g-AppleFontSmoothing'), 'utf8')
		).resolves.toBe('0\nType is integer\n');

		const second = await sync();

		expect(second.status).toBe(0);
		expect(second.commands).toMatchInlineSnapshot(`
		"git -C <directory>/domfiles/home/.local/bin/../../.. rev-parse HEAD
		brew --version
		git -C <directory>/domfiles rev-parse HEAD
		"
	`);
		expect(second.stdout).toMatchInlineSnapshot(`
		"
		domfiles sync macos · <host>

		✓ Sync complete · <time>
		"
	`);

		await writeFile(
			join(home, 'com.apple.dock-showhidden'),
			'1\nType is string\n'
		);
		await writeFile(
			join(home, 'com.apple.dock-tilesize'),
			'32\nType is integer\n'
		);
		const changed = await sync();

		expect(changed.status).toBe(0);
		expect(changed.commands).toMatchInlineSnapshot(`
		"git -C <directory>/domfiles/home/.local/bin/../../.. rev-parse HEAD
		brew --version
		git -C <directory>/domfiles rev-parse HEAD
		write tilesize
		write showhidden
		killall Dock
		"
	`);
		expect(changed.stdout).toMatchInlineSnapshot(`
		"
		domfiles sync macos · <host>

		macOS settings
		  ✓ Set the Dock icon size to 48 pixels
		  ✓ Made hidden apps translucent in the Dock
		  ✓ Restarted Dock

		✓ Sync complete · <time>
		"
	`);

		await writeFile(
			join(home, 'com.apple.dock-tilesize'),
			'32\nType is integer\n'
		);
		await writeFile(
			join(home, 'com.apple.loginwindow-ClockFontWeight'),
			'100\nType is integer\n'
		);

		const failed = await sync({ failWrite: 'ClockFontWeight' });

		expect(failed.status).toBe(1);
		expect(failed.commands).toMatchInlineSnapshot(`
			"git -C <directory>/domfiles/home/.local/bin/../../.. rev-parse HEAD
			brew --version
			git -C <directory>/domfiles rev-parse HEAD
			write tilesize
			write ClockFontWeight
			killall Dock
			"
		`);
		expect(failed.stdout).toMatchInlineSnapshot(`
			"
			domfiles sync macos · <host>

			macOS settings
			  ✓ Set the Dock icon size to 48 pixels
			  ✓ Restarted Dock

			× Sync failed · <time>
			  Changes applied · macOS settings

			Next steps
			  1. Resolve the error, then retry the sync:

			domfiles sync macos

			"
		`);
		expect(failed.stderr).toMatchInlineSnapshot(`
			"$ defaults write com.apple.dock tilesize -int 48
			$ defaults write com.apple.loginwindow ClockFontWeight -int 500
			  × \`defaults\` failed while writing \`ClockFontWeight\` in \`com.apple.loginwindow\`
			$ killall Dock
			"
		`);
	}
);

test(
	'retries a failed restart without rewriting matching preferences',
	{ timeout: 20_000 },
	async () => {
		await using directory = await createTestDirectory();
		const { sync } = await createMacFixture(directory.path);

		const failed = await sync({ failRestart: 'Dock' });

		expect(failed.status).toBe(0);
		expect(failed.stdout).toMatchInlineSnapshot(`
			"
			domfiles sync macos · <host>

			macOS settings
			  ✓ Enabled full keyboard access
			  ✓ Disabled automatic window animations
			  ✓ Disabled Finder animations
			  ✓ Disabled font smoothing
			  ✓ Disabled screenshot thumbnails
			  ✓ Disabled Terminal prompt marks
			  ✓ Set the Dock icon size to 48 pixels
			  ✓ Made hidden apps translucent in the Dock
			  ✓ Set the login clock font
			  ✓ Set the login clock weight
			  ✓ Disabled App Store video autoplay
			  ✓ Saved the autoplay preference
			  ✓ Disabled App Store review prompts
			  ✓ Set the printer app to quit when finished
			  ▴ Failed to restart Dock
			  ✓ Restarted Finder
			  ✓ Restarted SystemUIServer

			▴ Sync complete with 1 warning · <time>

			Next steps
			  1. Check the settings, then retry locally:

			domfiles sync macos

			"
		`);

		const retry = await sync();

		expect(retry.status).toBe(0);
		expect(retry.commands).toMatchInlineSnapshot(`
		"git -C <directory>/domfiles/home/.local/bin/../../.. rev-parse HEAD
		brew --version
		git -C <directory>/domfiles rev-parse HEAD
		killall Dock
		"
	`);

		const current = await sync();

		expect(current.status).toBe(0);
		expect(current.commands).not.toContain('killall');
	}
);

test(
	'restarts the app when `defaults` fails after saving a setting',
	{ timeout: 20_000 },
	async () => {
		await using directory = await createTestDirectory();
		const { home, sync } = await createMacFixture(directory.path);
		await sync();
		await writeFile(
			join(home, 'com.apple.dock-tilesize'),
			'32\nType is integer\n'
		);

		const failed = await sync({ failAfterWrite: 'tilesize' });

		expect(failed.status).toBe(1);
		expect(failed.stdout).toMatchInlineSnapshot(`
			"
			domfiles sync macos · <host>

			macOS settings
			  ✓ Set the Dock icon size to 48 pixels
			  ✓ Restarted Dock

			× Sync failed · <time>
			  Changes applied · macOS settings

			Next steps
			  1. Resolve the error, then retry the sync:

			domfiles sync macos

			"
		`);
		expect(failed.stderr).toMatchInlineSnapshot(`
			"$ defaults write com.apple.dock tilesize -int 48
			  × \`defaults\` failed while writing \`tilesize\` in \`com.apple.dock\`
			$ killall Dock
			"
		`);
		expect(failed.commands).toMatchInlineSnapshot(`
		"git -C <directory>/domfiles/home/.local/bin/../../.. rev-parse HEAD
		brew --version
		git -C <directory>/domfiles rev-parse HEAD
		write tilesize
		killall Dock
		"
	`);
	}
);

test(
	'reports that Library is visible even if `chflags` fails after unhiding it',
	{ timeout: 20_000 },
	async () => {
		await using directory = await createTestDirectory();
		const { sync } = await createMacFixture(directory.path);
		await sync();
		const stubs = join(directory.path, 'stubs');
		await writeExecutable(
			join(stubs, 'stat'),
			`#!/bin/sh
if [ -e "$HOME/revealed" ]; then echo -; else echo hidden; fi
`
		);
		await writeExecutable(
			join(stubs, 'chflags'),
			`#!/bin/sh
touch "$HOME/revealed"
exit 143
`
		);

		const failed = await sync();

		expect(failed.status).toBe(1);
		expect(failed.stdout).toMatchInlineSnapshot(`
			"
			domfiles sync macos · <host>

			macOS settings
			  ✓ Made the Library folder visible
			  ✓ Restarted Finder

			× Sync failed · <time>
			  Changes applied · macOS settings

			Next steps
			  1. Resolve the error, then retry the sync:

			domfiles sync macos

			"
		`);
		expect(failed.stderr).toMatchInlineSnapshot(`
			"$ chflags nohidden ~/Library
			  × \`chflags\` failed while making the Library folder visible
			$ killall Finder
			"
		`);
	}
);

test(
	'clears a pending restart when the app is no longer running',
	{ timeout: 20_000 },
	async () => {
		await using directory = await createTestDirectory();
		const { sync } = await createMacFixture(directory.path);
		await sync({ failRestart: 'Dock' });

		const stopped = await sync({ stoppedApp: 'Dock' });

		expect(stopped.status).toBe(0);
		expect(stopped.commands).not.toContain('killall');
		expect(stopped.stdout).toMatchInlineSnapshot(`
		"
		domfiles sync macos · <host>

		✓ Sync complete · <time>
		"
	`);

		const launched = await sync();

		expect(launched.status).toBe(0);
		expect(launched.commands).not.toContain('killall');
	}
);

test(
	'removes extra trailing newlines from string preferences',
	{ timeout: 20_000 },
	async () => {
		await using directory = await createTestDirectory();
		const { home, sync } = await createMacFixture(directory.path);
		await sync();
		await writeFile(
			join(home, 'com.apple.loginwindow-ClockFontIdentifier'),
			'rounded\n\nType is string\n'
		);
		await writeFile(
			join(home, 'com.apple.AppStore-AutoPlayVideoSetting'),
			'off\n\nType is string\n'
		);

		const result = await sync({ failWrite: 'AutoPlayVideoSetting' });

		expect(result.status).toBe(0);
		expect(result.commands).toMatchInlineSnapshot(`
		"git -C <directory>/domfiles/home/.local/bin/../../.. rev-parse HEAD
		brew --version
		git -C <directory>/domfiles rev-parse HEAD
		write ClockFontIdentifier
		write AutoPlayVideoSetting
		"
	`);
		expect(result.stdout).toMatchInlineSnapshot(`
		"
		domfiles sync macos · <host>

		macOS settings
		  ✓ Set the login clock font
		  ▴ \`defaults\` failed while writing \`AutoPlayVideoSetting\` for the App Store

		▴ Sync complete with 1 warning · <time>

		Next steps
		  1. Review the affected settings in the App Store

		"
	`);
	}
);

test.each([
	{
		fail: '',
		label: 'logs cleanup commands and hides their output on success',
	},
	{ fail: 'pnpm', label: 'shows both streams when `pnpm store prune` fails' },
	{ fail: 'xcrun', label: 'shows both streams when simulator cleanup fails' },
])('$label', async ({ fail }) => {
	await using directory = await createTestDirectory();
	await createFixture(directory.path);
	await useStage(directory.path, 'clean');
	const stubs = join(directory.path, 'stubs');
	await writeExecutable(join(stubs, 'xcodebuild'), '#!/bin/sh\nexit 0\n');

	for (const command of ['brew', 'pnpm', 'xcrun']) {
		await writeExecutable(
			join(stubs, command),
			`#!/bin/sh
printf '${command} %s\\n' "$*" >> "$COMMAND_LOG"
printf '${command} output\\n'
printf '${command} diagnostic' >&2
if [ "$FAIL" = "${command}" ]; then exit 7; fi
`
		);
	}

	const result = await runCommand(
		directory.path,
		'domfiles',
		['sync', 'clean'],
		{
			FAIL: fail,
		}
	);

	expect(result).toMatchSnapshot();
});

test.each([
	['the old Tailscale keg', '/opt/homebrew/Cellar/tailscale/1.82.0'],
	['another package', '/opt/homebrew/Cellar/foo/1.0'],
])(
	'reports a cleanup warning for %s and continues pruning',
	{ timeout: 20_000 },
	async (_, path) => {
		await using directory = await createTestDirectory();
		await createFixture(directory.path);
		await useStage(directory.path, 'clean');
		const stubs = join(directory.path, 'stubs');
		const release = join(directory.path, 'release');

		await writeExecutable(
			join(stubs, 'brew'),
			`#!/bin/sh
if [ "$1" = cleanup ]; then
  printf 'Error: Permission den' >&2
  printf 'cleanup started\\n' >> "$COMMAND_LOG"
  until [ -e "$RELEASE" ]; do sleep 0.05; done
  printf 'ied @ apply2files - %s' "$KEG" >&2
  exit 1
fi
`
		);
		await writeExecutable(
			join(stubs, 'pnpm'),
			'#!/bin/sh\nprintf "pruned\\n"\n'
		);
		await writeExecutable(join(stubs, 'xcodebuild'), '#!/bin/sh\nexit 1\n');

		const run = startCommand(
			directory.path,
			'domfiles',
			['sync', 'clean'],
			{ KEG: path, RELEASE: release }
		);

		await waitForLine(
			join(directory.path, 'commands.log'),
			'cleanup started'
		);

		expect(run.stderr()).toBe('  $ brew cleanup --prune=all\n');
		expect(run.stdout()).toMatchInlineSnapshot(`
			"
			domfiles sync clean · <host>

			Maintenance
			"
		`);

		await writeFile(release, '');
		const result = await run.done;

		expect(result.status).toBe(0);
		expect(result.stdout).toMatchSnapshot();
		expect(result.stderr).toMatchInlineSnapshot(`
		"  $ brew cleanup --prune=all
		  $ pnpm --dir <directory>/domfiles store prune
		"
	`);
	}
);

test('removes the global Vitest skill, its links, and the lockfile after each install', async () => {
	await using directory = await createTestDirectory();
	await createFixture(directory.path);
	await useStage(directory.path, 'migrate');
	const home = join(directory.path, 'home');
	const skills = join(home, '.agents/skills');
	const vitest = join(skills, 'vitest');
	const lockfile = join(home, '.agents/.skill-lock.json');
	const claude = join(home, '.claude/skills');
	const antigravity = join(home, '.gemini/config/skills');
	const domfleet = join(directory.path, 'domfleet');

	const install = async () => {
		await mkdir(vitest, { recursive: true });
		await writeFile(join(vitest, 'SKILL.md'), 'Vitest');
		await writeFile(lockfile, '{"skills":{"foo":{},"vitest":{}}}');

		for (const client of [antigravity, claude]) {
			await mkdir(client, { recursive: true });
			await symlink(vitest, join(client, 'vitest'));
		}
	};

	const migrate = async () =>
		runCommand(directory.path, 'domfiles', ['sync', 'migrate']);

	await install();
	await mkdir(join(skills, 'prose'));
	await symlink(domfleet, join(skills, 'domfleet'));

	const first = await migrate();
	const remaining = await readdir(skills);

	expect(first.status).toBe(0);
	expect(first.stdout).toMatchInlineSnapshot(`
		"
		domfiles sync migrate · <host>

		Home directory
		  ✓ Removed 2 retired skill links
		  ✓ Removed ~/.agents/skills/vitest
		  ✓ Removed ~/.agents/.skill-lock.json

		✓ Sync complete · <time>
		"
	`);
	expect(first.stderr).toBe('');
	await expect(lstat(lockfile)).rejects.toMatchObject({ code: 'ENOENT' });
	await expect(readdir(antigravity)).resolves.toStrictEqual([]);
	await expect(readdir(claude)).resolves.toStrictEqual([]);
	expect(remaining.toSorted()).toStrictEqual(['domfleet', 'prose']);
	await expect(readlink(join(skills, 'domfleet'))).resolves.toBe(domfleet);

	const second = await migrate();

	expect(second.status).toBe(0);
	expect(second.stdout).toMatchInlineSnapshot(`
		"
		domfiles sync migrate · <host>

		✓ Sync complete · <time>
		"
	`);
	expect(second.stderr).toBe('');

	await install();
	const third = await migrate();

	expect(third.status).toBe(0);
	expect(third.stdout).toBe(first.stdout);
	expect(third.stderr).toBe('');
	await expect(lstat(vitest)).rejects.toMatchObject({ code: 'ENOENT' });
	await expect(lstat(lockfile)).rejects.toMatchObject({ code: 'ENOENT' });
	await expect(readdir(antigravity)).resolves.toStrictEqual([]);
	await expect(readdir(claude)).resolves.toStrictEqual([]);
});

test.each([
	{
		expected: ['.skill-lock.json', 'skills'],
		outcome: 'keeps the Vitest skill and the lockfile',
		parent: '.agents',
	},
	{
		expected: ['skills'],
		outcome: 'keeps the Vitest skill but removes the lockfile',
		parent: '.agents/skills',
	},
])('$outcome when `~/$parent` is a symlink', async ({ expected, parent }) => {
	await using directory = await createTestDirectory();
	await createFixture(directory.path);
	await useStage(directory.path, 'migrate');
	const home = join(directory.path, 'home');
	const link = join(home, parent);
	const target = join(directory.path, 'foo');
	const vitest = join(home, '.agents/skills/vitest');
	const lockfile = join(home, '.agents/.skill-lock.json');

	await mkdir(dirname(link), { recursive: true });
	await mkdir(target);
	await symlink(target, link);
	await mkdir(vitest, { recursive: true });
	await writeFile(join(vitest, 'SKILL.md'), 'Vitest');
	await writeFile(lockfile, '{}');

	const result = await runCommand(directory.path, 'domfiles', [
		'sync',
		'migrate',
	]);
	const remaining = await readdir(join(home, '.agents'));

	expect(result.status).toBe(0);
	await expect(readFile(join(vitest, 'SKILL.md'), 'utf8')).resolves.toBe(
		'Vitest'
	);
	expect(remaining.toSorted()).toStrictEqual(expected);
});

test.each([
	['.agents', 'skills'],
	['.agents/skills', ''],
	['.claude', 'skills'],
	['.claude/skills', ''],
	['.gemini', 'config/skills'],
	['.gemini/config', 'skills'],
	['.gemini/config/skills', ''],
])(
	'preserves skill links when `~/%s` points into a project',
	async (parent, subdirectory) => {
		await using directory = await createTestDirectory();
		await createFixture(directory.path);
		await useStage(directory.path, 'migrate');
		const link = join(directory.path, 'home', parent);
		const project = join(directory.path, 'project');
		const skills = join(project, subdirectory);
		const vitest = join(skills, 'vitest');
		const target = join(directory.path, 'vitest');
		await mkdir(dirname(link), { recursive: true });
		await mkdir(skills, { recursive: true });
		await symlink(project, link);
		await symlink(target, vitest);

		const result = await runCommand(directory.path, 'domfiles', [
			'sync',
			'migrate',
		]);

		expect(result.status).toBe(0);
		await expect(readlink(vitest)).resolves.toBe(target);
	}
);

test('removes vim-plug and the three retired Vim plugins only once', async () => {
	await using directory = await createTestDirectory();
	await createFixture(directory.path);
	await useStage(directory.path, 'migrate');
	const vim = join(directory.path, 'home/.vim');
	const autoload = join(vim, 'autoload');
	await mkdir(autoload, { recursive: true });
	await writeFile(join(autoload, 'plug.vim'), 'foo');
	await writeFile(join(autoload, 'plug.vim.old'), 'bar');

	for (const name of ['vim-polyglot', 'vim-rsi', 'vim-sensible']) {
		const plugin = join(vim, 'plugged', name);
		await mkdir(plugin, { recursive: true });
		await writeFile(join(plugin, 'foo.vim'), 'foo');
	}

	const migrate = async () =>
		runCommand(directory.path, 'domfiles', ['sync', 'migrate']);
	const first = await migrate();

	expect(first.status).toBe(0);
	expect(first.stdout).toMatchInlineSnapshot(`
		"
		domfiles sync migrate · <host>

		Home directory
		  ✓ Removed ~/.vim/autoload/plug.vim
		  ✓ Removed ~/.vim/autoload/plug.vim.old
		  ✓ Removed ~/.vim/plugged/vim-polyglot
		  ✓ Removed ~/.vim/plugged/vim-rsi
		  ✓ Removed ~/.vim/plugged/vim-sensible

		✓ Sync complete · <time>
		"
	`);
	expect(first.stderr).toBe('');
	await expect(lstat(vim)).rejects.toMatchObject({ code: 'ENOENT' });

	const second = await migrate();

	expect(second.status).toBe(0);
	expect(second.stdout).toMatchInlineSnapshot(`
		"
		domfiles sync migrate · <host>

		✓ Sync complete · <time>
		"
	`);
	expect(second.stderr).toBe('');
});

test('keeps Vim symlinks and unrelated files during migration', async () => {
	await using directory = await createTestDirectory();
	await createFixture(directory.path);
	await useStage(directory.path, 'migrate');
	const vim = join(directory.path, 'home/.vim');
	const plugged = join(vim, 'plugged');
	const target = join(directory.path, 'foo');
	await mkdir(plugged, { recursive: true });
	await mkdir(target);
	await writeFile(join(target, 'plug.vim'), 'foo');
	await symlink(target, join(vim, 'autoload'));
	await symlink(target, join(plugged, 'vim-rsi'));
	await mkdir(join(plugged, 'vim-sensible'));
	await mkdir(join(plugged, 'vim-foo'));

	const result = await runCommand(directory.path, 'domfiles', [
		'sync',
		'migrate',
	]);
	const remaining = await readdir(plugged);

	expect(result.status).toBe(0);
	expect(result.stdout).toMatchInlineSnapshot(`
		"
		domfiles sync migrate · <host>

		Home directory
		  ✓ Removed ~/.vim/plugged/vim-sensible

		✓ Sync complete · <time>
		"
	`);
	expect(result.stderr).toBe('');
	await expect(readFile(join(target, 'plug.vim'), 'utf8')).resolves.toBe(
		'foo'
	);
	await expect(readlink(join(vim, 'autoload'))).resolves.toBe(target);
	await expect(readlink(join(plugged, 'vim-rsi'))).resolves.toBe(target);
	expect(remaining.toSorted()).toStrictEqual(['vim-foo', 'vim-rsi']);
});

test(
	'streams Fish plugin output and passes the warning to a waiting sync',
	{ timeout: 20000 },
	async () => {
		await using directory = await createTestDirectory();
		await createFixture(directory.path);
		await useStage(directory.path, 'update');

		const stubs = join(directory.path, 'stubs');
		const autoload = join(directory.path, 'home/.vim/autoload');
		const gate = join(directory.path, 'release');

		// Even with vim-plug installed, `sync update` must not launch Vim.
		await mkdir(autoload, { recursive: true });
		await writeFile(join(autoload, 'plug.vim'), 'plug\n');
		await writeExecutable(join(stubs, 'pnpm'), '#!/bin/sh\nexit 1\n');
		await writeExecutable(
			join(stubs, 'fish'),
			`#!/bin/sh
if [ "$2" = "fisher update" ]; then
  printf 'First line'
  until [ -e "$RELEASE" ]; do sleep 0.05; done
  printf '\\nLast line\\n'
  exit 1
fi
`
		);
		await writeExecutable(join(stubs, 'vim'), '#!/bin/sh\nexit 1\n');

		const start = () =>
			startCommand(directory.path, 'domfiles', ['sync', 'update'], {
				RELEASE: gate,
			});
		const owner = start();
		await waitForOutput(owner, 'First line');
		const waiter = start();
		await waitForOutput(waiter, LOCK_WAITING_MESSAGE);
		await writeFile(gate, '');
		const first = await owner.done;
		const second = await waiter.done;

		expect(first.status).toBe(0);
		expect(first.stdout).toMatchInlineSnapshot(`
		"
		domfiles sync update · <host>

		Extensions

		First line
		Last line

		  ▴ Failed to update Fish plugins

		▴ Sync complete with 1 warning · <time>

		Next steps
		  1. Resolve the plugin issue, then retry updates:

		domfiles sync update

		"
	`);
		expect(first.stderr).toMatchInlineSnapshot(`
		"  $ fish --command 'fisher update'
		"
	`);
		expect(second.status).toBe(0);
		expect(second.stdout).toMatchInlineSnapshot(`
		"
		domfiles sync update · <host>
		  Waiting for another sync to finish
		  Reusing the result of the same sync command

		▴ Sync complete with 1 warning · <time>

		Next steps
		  1. Resolve the plugin issue, then retry updates:

		domfiles sync update

		"
	`);
		expect(second.stderr).toBe('');
	}
);

test('balances wrapped lines without splitting commands or paths', async () => {
	await using directory = await createTestDirectory();
	await createFixture(directory.path);
	await appendFile(
		join(directory.path, 'domfiles/home/.local/share/domfiles/sync/setup'),
		`
ui_width=40
sync_setup() (
  sync_select_section 'Home directory'
  sync_skipped 'Skipped Tailscale setup in this non-interactive run'
  sync_changed 'Linked ~/.config/one-long-unbroken-filename-that-is-wider-than-the-terminal'
  sync_changed 'Linked /tmp/a checkout with spaces/.config/fish/plugins/linked-file'
  sync_detail 'Move \`some directory/another long filename\` aside'
  sync_detail "Check $(sync_path 'long folder with \`release\` in the path/file.txt') first"
  sync_command pnpm --dir "$DOMFILES" --loglevel=error install --frozen-lockfile
)
`
	);
	const result = await runCommand(directory.path, 'domfiles', [
		'sync',
		'setup',
	]);

	expect(result.status).toBe(0);
	expect(result.stdout).toMatchInlineSnapshot(`
		"
		domfiles sync setup · <host>

		Home directory
		  – Skipped Tailscale setup in
		    this non-interactive run
		  ✓ Linked
		    ~/.config/one-long-unbroken-filename-that-is-wider-than-the-terminal
		  ✓ Linked
		    /tmp/a checkout with spaces/.config/fish/plugins/linked-file
		  Move
		  \`some directory/another long filename\`
		  aside
		  Check
		  \`\` long folder with \`release\` in the path/file.txt \`\`
		  first

		✓ Sync complete · <time>
		"
	`);
	expect(result.stderr).toMatchInlineSnapshot(`
		"  $ pnpm --dir <directory>/domfiles --loglevel=error install --frozen-lockfile
		"
	`);
});

test('fits dependency checks into two columns on a narrow terminal', async () => {
	await using directory = await createTestDirectory();
	await createFixture(directory.path);
	await appendFile(
		join(directory.path, 'domfiles/home/.local/share/domfiles/sync/update'),
		'\nui_width=40\n'
	);
	await writeFile(
		join(directory.path, 'domfiles/home/.local/share/domfiles/environment'),
		`environment_checks() {
  ui_environment false \\
    '✓' brew 5.1.0 '' \\
    '✓' fish 4.5.0 '' \\
    '✓' fisher 4.4.5 '' \\
    '✓' git 2.54.0 '' \\
    '✓' node 26.4.0 '' \\
    '✓' pnpm 11.0.0 '' \\
    '✓' tailscale 1.106.5 ''
}
`
	);

	const result = await runCommand(directory.path, 'domfiles', ['sync']);

	expect(result.status).toBe(0);
	expect(result.stdout).toMatchInlineSnapshot(`
		"
		domfiles sync · <host>

		Repository
		  – Skipped the repository update on a detached HEAD
		stage migrate
		stage setup
		stage install
		stage macos
		stage update
		stage clean

		Environment
		  ✓ brew 5.1.0       ✓ fish 4.5.0
		  ✓ fisher 4.4.5     ✓ git 2.54.0
		  ✓ node 26.4.0      ✓ pnpm 11.0.0
		  ✓ tailscale 1.106.5

		✓ Sync complete · <time>
		"
	`);
	expect(result.stderr).toBe('');
});

test('separates Fisher version output from the update command in CI', async () => {
	await using directory = await createTestDirectory();
	await createFixture(directory.path);
	await useStage(directory.path, 'update');

	// Check the spacing between commands on stderr and output on stdout.
	await appendFile(
		join(directory.path, 'domfiles/home/.local/share/domfiles/sync/update'),
		'\nexec 2>&1\n'
	);

	const stubs = join(directory.path, 'stubs');
	await writeExecutable(
		join(stubs, 'pnpm'),
		'#!/bin/sh\necho pnpm >> "$COMMAND_LOG"\n'
	);
	await writeExecutable(
		join(stubs, 'fish'),
		`#!/bin/sh
if [ "$2" = "fisher --version" ]; then printf 'Fisher version'; fi
`
	);

	const result = await runCommand(
		directory.path,
		'domfiles',
		['sync', 'update'],
		{ CI: '1' }
	);

	expect(result.status).toBe(0);
	expect(result.commands).not.toContain('pnpm');
	expect(result.stdout).toMatchInlineSnapshot(`
		"
		domfiles sync update · <host>

		Extensions
		  $ fish --version
		  $ fish --command 'fisher --version'

		Fisher version

		  $ fish --command 'fisher update'

		✓ Sync complete · <time>
		"
	`);
	expect(result.stderr).toBe('');
});

test('treats a busy checkout lock as an error during required recovery', async () => {
	await using directory = await createTestDirectory();
	await createFixture(directory.path);
	const state = join(directory.path, 'home/.local/state/domfiles');
	const id = await readUpdateId(join(directory.path, 'domfiles'));
	await mkdir(state, { recursive: true });
	await writeFile(join(state, `update-${id}`), '');
	await writeExecutable(
		join(directory.path, 'stubs/lockf'),
		'#!/bin/sh\nif [ "$4" = 4 ]; then exit 75; fi\nexit 0\n'
	);

	const result = await runCommand(directory.path, 'domfiles', [
		'sync',
		'install',
	]);

	expect(result.status).toBe(1);
	expect(result.stderr).toBe(
		'  × The checkout lock is still held after 1 minute. Sync left the checkout unchanged\n'
	);
	expect(result.stdout).toMatchInlineSnapshot(`
		"
		domfiles sync install · <host>

		Repository
		  Recovering from an interrupted repository update
		  Waiting for the previous repository update to release the checkout lock

		× Sync failed · <time>
		  Sync stopped before any stages ran

		Next steps
		  1. Resolve the error, then retry the sync:

		domfiles sync install

		"
	`);
});

test.each([
	{
		label: 'suggests one command to repair both unreadable Tailscale links',
		mode: 'both',
		path: 'opt/tailscale',
		stage: ['clean'],
	},
	{
		label: 'suggests repairing only the unreadable Tailscale link during a full sync',
		mode: 'one',
		path: 'var/homebrew/linked/tailscale',
		stage: [],
	},
	{
		label: 'suggests checking access without `sudo` for a user-owned Tailscale link',
		mode: 'owner',
		path: 'opt/tailscale',
		stage: ['clean'],
	},
	{
		label: 'omits Tailscale advice for a path ending in `tailscale-other`',
		mode: 'other',
		path: 'opt/tailscale',
		stage: ['clean'],
	},
])('$label', { timeout: 20_000 }, async ({ mode, path, stage }) => {
	await using directory = await createTestDirectory();
	await createFixture(directory.path);
	await useStage(directory.path, 'clean');
	const stubs = join(directory.path, 'stubs');
	const prefix = join(directory.path, 'brew prefix');
	const release = join(directory.path, 'release');

	for (const folder of ['opt', 'var/homebrew/linked']) {
		await mkdir(join(prefix, folder), { recursive: true });
		await symlink('target', join(prefix, folder, 'tailscale'));
	}

	await writeExecutable(
		join(stubs, 'brew'),
		`#!/bin/sh
case "$1" in
  --prefix) printf '%s\\n' "$PREFIX" ;;
  cleanup)
    printf 'Error: Permission denied @ rb_readlink - %s/%s' "$PREFIX" "$LINK" >&2
    printf 'cleanup started\\n' >> "$COMMAND_LOG"
    until [ -e "$RELEASE" ]; do sleep 0.05; done
    if [ "$MODE" = other ]; then printf -- '-other' >&2; fi
    printf '\\n' >&2
    exit 1
    ;;
esac
`
	);
	await writeExecutable(
		join(stubs, 'stat'),
		`#!/bin/sh
if [ "$2" = '%Su:%Sg:%Sp' ]; then
  if [ "$MODE" = owner ]; then printf 'user:admin:lrwx-----T\\n'; else printf 'root:admin:lrwx-----T\\n'; fi
else
  command -p stat "$@"
fi
`
	);
	await writeExecutable(
		join(stubs, 'readlink'),
		`#!/bin/sh
case "$1" in
  "$PREFIX"/opt/tailscale) [ "$MODE" = one ] || exit 1 ;;
  "$PREFIX"/var/homebrew/linked/tailscale) exit 1 ;;
esac
command -p readlink "$@"
`
	);
	await writeExecutable(
		join(stubs, 'uname'),
		"#!/bin/sh\nprintf 'Darwin\\n'\n"
	);
	await writeExecutable(join(stubs, 'xcodebuild'), '#!/bin/sh\nexit 1\n');
	await writeExecutable(join(stubs, 'pnpm'), '#!/bin/sh\nexit 0\n');
	await writeExecutable(
		join(stubs, 'sudo'),
		'#!/bin/sh\nprintf "sudo\\n" >> "$COMMAND_LOG"\nexit 1\n'
	);
	const start = () =>
		startCommand(directory.path, 'domfiles', ['sync', ...stage], {
			LINK: path,
			MODE: mode,
			PREFIX: prefix,
			RELEASE: release,
		});
	const owner = start();
	await waitForLine(join(directory.path, 'commands.log'), 'cleanup started');
	const waiter = start();
	await waitForOutput(waiter, LOCK_WAITING_MESSAGE);
	await writeFile(release, '');
	const first = await owner.done;
	const second = await waiter.done;

	expect(first.status).toBe(0);
	expect(first.stdout).toMatchSnapshot();
	expect(first.commands).not.toContain('sudo');
	expect(second.status).toBe(0);
	expect(second.stderr).toBe('');
	expect(second.stdout).toContain(
		'Reusing the result of the same sync command'
	);
	expect(second.stdout.slice(second.stdout.indexOf('▴ Sync'))).toBe(
		first.stdout.slice(first.stdout.indexOf('▴ Sync'))
	);
});

test('keeps terminal output next to each command and hides silent sections', async () => {
	await using directory = await createTestDirectory();
	await createFixture(directory.path);
	const checkout = join(directory.path, 'domfiles');
	await writeExecutable(
		join(checkout, 'home/.local/bin/terminal'),
		`#!/bin/sh
if [ "$(uname -s)" = Darwin ]; then
  exec script -q /dev/null domfiles/home/.local/bin/domfiles sync install
fi
exec script -qec 'exec domfiles/home/.local/bin/domfiles sync install' /dev/null
`
	);
	await writeFile(
		join(checkout, 'home/.local/share/domfiles/sync/install'),
		`sync_install() (
  sync_select_section Packages
  sync_run brew update --quiet
  sync_run brew upgrade --overwrite
  sync_run true
  sync_run foo "bar baz" || [ "$?" -eq 7 ]
  DOMFILES_SUPPRESSED=true
  sync_select_section Maintenance
  sync_run true
)
`
	);
	await writeExecutable(
		join(directory.path, 'stubs/brew'),
		`#!/bin/sh
if [ "$1" = update ]; then exec 1>&2; fi
if [ -t 1 ]; then printf '\\033[32m==>\\033[0m '; fi
printf '%s\\n' "$1"
`
	);
	await writeExecutable(
		join(directory.path, 'stubs/foo'),
		`#!/bin/sh
if [ -t 1 ] && [ -t 2 ]; then printf '%s\\n' "$1"; fi
exit 7
`
	);

	const result = await runCommand(directory.path, 'terminal', [], {
		TERM: 'dumb',
	});

	// On macOS, `script` can echo `^D` and two backspaces when stdin closes.
	const output = result.stdout
		.replace('^D\b\b', '')
		.replaceAll(/\r+\n/g, '\n');

	expect(result.status).toBe(0);
	expect(result.stderr).toBe('');
	expect(output).toMatchInlineSnapshot(`
		"
		domfiles sync install · <host>

		Packages
		  $ brew update --quiet
		==> update
		  $ brew upgrade --overwrite
		==> upgrade
		  $ true
		  $ foo 'bar baz'
		bar baz

		✓ Sync complete · <time>
		"
	`);
});

test('prints a blank line between service commands on a terminal', async () => {
	await using directory = await createTestDirectory();
	await createFixture(directory.path);
	await writeFile(
		join(
			directory.path,
			'domfiles/home/.local/share/domfiles/sync/install'
		),
		`
__is_stdout_tty() { return 0; }
sync_install() (
  sync_select_section Packages
  sync_run brew upgrade --overwrite
  sync_select_section Tailscale
  sync_run sudo /test/bin/brew services stop tailscale
  sync_run sudo /test/bin/brew services start tailscale
  sync_changed 'Restarted Tailscale'
)
`
	);
	await writeExecutable(
		join(directory.path, 'stubs/sudo'),
		`#!/bin/sh
printf 'Service %s\\n' "$3"
`
	);
	const result = await runCommand(directory.path, 'domfiles', [
		'sync',
		'install',
	]);

	expect(result.status).toBe(0);
	expect(result.stdout).toMatchInlineSnapshot(`
		"
		domfiles sync install · <host>

		Packages

		Tailscale

		Service stop


		Service start

		  ✓ Restarted Tailscale

		✓ Sync complete · <time>
		"
	`);
	expect(result.stderr).toMatchInlineSnapshot(`
		"  $ brew upgrade --overwrite
		  $ sudo /test/bin/brew services stop tailscale
		  $ sudo /test/bin/brew services start tailscale
		"
	`);
});
