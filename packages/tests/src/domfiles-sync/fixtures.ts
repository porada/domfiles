import { spawn, spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import {
	chmod,
	copyFile,
	lstat,
	mkdir,
	mkdtempDisposable,
	readdir,
	readFile,
	realpath,
	rm,
	symlink,
	writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { stripVTControlCharacters } from 'node:util';
import { expect, onTestFinished, vi } from 'vite-plus/test';

export type CheckoutState = {
	branch: string;
	commits: string;
	index: string;
	stashes: string;
	status: string;
	worktree: string;
};

export type CommandResult = {
	commands: string;
	status: number | undefined;
	stderr: string;
	stdout: string;
};

type Failure = { command: string; stub: string } | { git: string[] };

export type FailureCase = {
	failure?: Failure;
	gate?: string;
	label: string;
	modes?: Array<{ mode: number; path: string }>;
	change?: (update: string) => Promise<void>;
	local?: (checkout: string) => Promise<void>;
};

export type GatedSync = {
	run: RunningCommand;
	release: () => Promise<void>;
};

export type InjectedFailure = {
	env: Record<string, string>;
	failures: number;
	readCommands: () => Promise<string>;
	readFailures: () => Promise<string[]>;
};

export type Interruption = {
	signal: NodeJS.Signals;
	target: 'group' | 'process';
};

export type RunningCommand = {
	done: Promise<CommandResult>;
	pid: number | undefined;
	stderr: () => string;
	stdout: () => string;
};

export type UpdatedState = {
	branch: string;
	commits: string;
	files: Record<'bar' | 'baz' | 'foo' | 'stagedBaz' | 'stagedFoo', string>;
	status: string;
};

export type UpdateLeftovers = {
	files: string[];
	refs: string;
	worktrees: number;
};

export type UpstreamFixture = {
	checkout: string;
	update: string;
	upstream: string;
};

export const CASKS = [
	'claude-code@latest',
	'codex',
	'google-chrome',
	't3-code@nightly',
	'vercel',
	'zed',
];

// Log all Git commands. Only the commit lookup that every sync makes succeeds.
const FIXTURE_GIT_STUB = `#!/bin/sh
printf 'git %s\\n' "$*" >> "$COMMAND_LOG"

case "$*" in
  *' rev-parse HEAD')
    printf '%s\\n' 0123456789abcdef0123456789abcdef01234567
    exit 0
    ;;
esac

exit 1
`;

export const FORMULAS = [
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

export const GIT_ENV = {
	GIT_AUTHOR_EMAIL: 'foo@example.com',
	GIT_AUTHOR_NAME: 'foo',
	GIT_COMMITTER_EMAIL: 'foo@example.com',
	GIT_COMMITTER_NAME: 'foo',
	GIT_CONFIG_GLOBAL: '/dev/null',
	GIT_CONFIG_NOSYSTEM: '1',
};

// Pause the first command matching `GIT_GATE`. Fail commands matching
// `GIT_FAILURES` in order with status 128. Both sets of patterns omit global
// options and use the `temp-index` prefix for a temporary index. Record each
// injected failure in `FAILURE_LOG` to advance to the next pattern. Log other
// commands in `GIT_COMMAND_LOG` when it is set.
const GIT_GATE_STUB = `#!/bin/sh
PATH="\${PATH#*:}"

print_command() {
  if [ -n "\${GIT_INDEX_FILE-}" ]; then
    printf 'temp-index '
  fi

  while :; do
    case "$1" in
      -c | -C)
        shift 2
        ;;
      *)
        break
        ;;
    esac
  done

  printf '%s\\n' "$*"
}

if [ -n "\${GIT_GATE-}\${GIT_FAILURES-}\${GIT_COMMAND_LOG-}" ]; then
  command="$(print_command "$@")"
fi

if [ -n "\${GIT_GATE-}" ] && [ ! -e "$GIT_GATE_LOG.done" ]; then
  case "$command" in
    $GIT_GATE)
      : > "$GIT_GATE_LOG.done"
      printf 'gate %s %s\\n' "$$" "$command" >> "$GIT_GATE_LOG"

      until [ -e "$GIT_GATE_RELEASE" ]; do
        command -p sleep 0.05
      done
      ;;
  esac
fi

if [ -n "\${GIT_FAILURES-}" ]; then
  failed="$(wc -l < "$FAILURE_LOG")"
  pattern="$(printf '%s\\n' "$GIT_FAILURES" | sed -n "$((failed + 1))p")"

  if [ -n "$pattern" ]; then
    case "$command" in
      $pattern)
        printf '%s\\n' "$command" >> "$FAILURE_LOG"
        exit 128
        ;;
    esac
  fi
fi

if [ -n "\${GIT_COMMAND_LOG-}" ]; then
  printf '%s\\n' "$command" >> "$GIT_COMMAND_LOG"
fi

exec git "$@"
`;

// Keep cleanup shorter than Vitest’s default test and hook timeouts so it can
// report which process groups are still running.
const GROUP_STOP_TIMEOUT = 2000;

// Skip permission tests when running as root.
export const IS_ROOT = process.getuid?.() === 0;

// Skip `sleep 1` to speed up Git lock retries. Pass every other duration,
// including the fetch timeout, to the real `sleep`.
export const LOCK_POLL_SLEEP_STUB = `#!/bin/sh
if [ "$1" = 1 ]; then
  exit
fi

PATH="\${PATH#*:}"
exec sleep "$@"
`;

export const LOCK_TEST_TIMEOUT = 20_000;

export const LOCK_WAITING_MESSAGE = 'Waiting for another sync to finish';

const processGroups = new Map<string, Set<number>>();

export const RECOVERY_TEST_TIMEOUT = 40_000;

export const REPOSITORY = join(import.meta.dirname, '../../../..');

const shutdowns = new Map<string, Promise<void>>();

const STAGE_GATE_STUB = `#!/bin/sh
trap 'printf "signaled %s\\n" "$$" >> "$STAGE_LOG"' HUP INT QUIT TERM
printf 'gate %s\\n' "$$" >> "$STAGE_LOG"

until [ -e "$STAGE_GATE" ]; do
  command -p sleep 0.05
done
`;

export const STAGES = [
	'clean',
	'install',
	'macos',
	'migrate',
	'setup',
	'update',
];

export async function writeExecutable(
	path: string,
	content: string
): Promise<void> {
	await writeFile(path, content);
	await chmod(path, 0o755);
}

function createStageStub(stage: string) {
	return `sync_${stage}() (
  printf 'stage %s\\n' ${stage}

  if [ -n "\${STAGE_LOG-}" ]; then
    trap 'printf "signaled %s\\n" "$$" >> "$STAGE_LOG"' HUP INT QUIT TERM
    printf 'start %s %s\\n' ${stage} "$$" >> "$STAGE_LOG"
    printf 'holder %s\\n' "\${DOMFILES_SYNC_LOCK_HOLDER-}" >> "$STAGE_LOG"

    if [ -n "\${STAGE_LINGER-}" ]; then
      (
        exec < /dev/null > /dev/null 2>&1

        until [ -e "$STAGE_LINGER" ]; do
          command -p sleep 0.05
        done
      ) &
    fi

    if [ -n "\${STAGE_OWNER-}" ]; then
      printf 'owner %s\\n' "$(ps -o stat= -p "$STAGE_OWNER" | tr -d ' ')" >> "$STAGE_LOG"
    fi

    if [ -n "\${STAGE_NESTED-}" ]; then
      nested_status=0
      "$DOMFILES_BIN_DIR/domfiles" sync "$STAGE_NESTED" < /dev/null > "$NESTED_OUTPUT" 2>&1 || nested_status="$?"
      printf 'nested %s\\n' "$nested_status" >> "$STAGE_LOG"
    fi

    if [ -n "\${STAGE_GATE-}" ]; then
      stage-gate
    fi

    printf 'end %s %s\\n' ${stage} "$$" >> "$STAGE_LOG"
  fi

  if [ "\${FAIL_STAGE-}" = ${stage} ]; then
    false
    printf 'continued after failure\\n'
  fi
)
`;
}

// Keep login-shell tools and package-manager shims out of sync fixtures.
export function fixturePath(directory: string): string {
	return [
		join(directory, 'stubs'),
		join(directory, 'tools'),
		'/usr/bin',
		'/bin',
		'/usr/sbin',
		'/sbin',
	].join(':');
}

export async function createFixture(directory: string): Promise<void> {
	const bin = join(directory, 'domfiles/home/.local/bin');
	const share = join(directory, 'domfiles/home/.local/share');
	const shell = process.env.DOMFILES_TEST_SHELL ?? 'sh';
	const stubs = join(directory, 'stubs');

	if (shell !== 'dash' && shell !== 'sh') {
		throw new Error('Set `DOMFILES_TEST_SHELL` to `dash` or `sh`');
	}

	await mkdir(join(share, 'domfiles/sync'), { recursive: true });
	await mkdir(bin, { recursive: true });
	await mkdir(stubs);
	await mkdir(join(directory, 'tools'));

	for (const command of ['git', 'jq']) {
		const path = spawnSync('sh', ['-c', 'command -v "$1"', 'sh', command], {
			encoding: 'utf8',
		}).stdout.trim();
		await symlink(path, join(directory, 'tools', command));
	}

	await mkdir(join(directory, 'home'));

	for (const command of [
		'domfiles',
		'domfiles-doctor',
		'domfiles-format',
		'domfiles-sync',
	]) {
		const script = await readFile(
			join(REPOSITORY, 'home/.local/bin', command),
			'utf8'
		);

		if (!script.startsWith('#!/bin/sh\n')) {
			throw new Error(
				`Expected the first line of \`${command}\` to be \`#!/bin/sh\``
			);
		}

		await writeExecutable(
			join(bin, command),
			script.replace('#!/bin/sh', `#!/bin/${shell}`)
		);
	}

	await copyFile(
		join(REPOSITORY, 'home/.local/share/domlib'),
		join(share, 'domlib')
	);

	for (const module of ['lock', 'recovery', 'report', 'repository']) {
		await copyFile(
			join(REPOSITORY, 'home/.local/share/domfiles/sync', module),
			join(share, 'domfiles/sync', module)
		);
	}

	for (const stage of [...STAGES, 'core']) {
		await writeFile(
			join(share, 'domfiles/sync', stage),
			createStageStub(stage)
		);
	}

	await writeExecutable(join(stubs, 'stage-gate'), STAGE_GATE_STUB);

	for (const module of ['doctor', 'managed', 'ui']) {
		await copyFile(
			join(REPOSITORY, 'home/.local/share/domfiles', module),
			join(share, 'domfiles', module)
		);
	}

	await writeFile(
		join(share, 'domfiles/environment'),
		"environment_checks() { printf '  dependencies\\n'; }\n"
	);
	await writeExecutable(
		join(stubs, 'brew'),
		'#!/bin/sh\nprintf \'brew %s\\n\' "$*" >> "$COMMAND_LOG"\n'
	);
	await writeExecutable(join(stubs, 'git'), FIXTURE_GIT_STUB);
	await writeExecutable(
		join(stubs, 'scutil'),
		"#!/bin/sh\nprintf 'foo\\n'\n"
	);
	await writeFile(join(directory, 'commands.log'), '');
}

// The temporary directory may appear under its original or resolved path, and
// the checkout path determines the update ID. Replace the host name on both
// platforms because only macOS gets it from the `scutil` stub.
export function normalizeOutput(output: string, directory: string): string {
	return stripVTControlCharacters(output)
		.replaceAll(realpathSync(directory), '<directory>')
		.replaceAll(directory, '<directory>')
		.replaceAll(/(?<=refs\/domfiles-sync\/|update-)\d+-\d+/g, '<id>')
		.replaceAll(/\b[\da-f]{40}\b/g, '<commit>')
		.replaceAll(/^(domfiles(?: [a-z-]+){0,2} · ).+$/gm, '$1<host>')
		.replaceAll(
			/(?<=^[×✓▴] Sync .+(?: · |\n {2}))(?:\d+ min )?\d+(?:\.\d+)? s$/gm,
			'<time>'
		)
		.replaceAll(/^hint:.*\n/gm, '');
}

function killProcessGroup(pid: number) {
	try {
		process.kill(-pid, 'SIGKILL');
	} catch (error) {
		const { code } = error as NodeJS.ErrnoException;

		// macOS reports `EPERM` for a group whose members have all exited.
		if (code !== 'EPERM' && code !== 'ESRCH') {
			throw error;
		}

		return false;
	}

	return true;
}

// Repeat the signal to catch processes forked during the previous attempt.
async function stopProcessGroup(pid: number, deadline: number) {
	while (killProcessGroup(pid)) {
		if (performance.now() > deadline) {
			throw new Error(`Process group ${pid} is still running`);
		}

		await setTimeout(10);
	}
}

// A lock owner watcher can outlive its command and keep writing to the test
// directory. Stop the remaining groups before removing it.
async function stopProcessGroups(directory: string) {
	let shutdown = shutdowns.get(directory);

	if (!shutdown) {
		const pids = processGroups.get(directory) ?? new Set<number>();
		const deadline = performance.now() + GROUP_STOP_TIMEOUT;

		shutdown = (async () => {
			const results = await Promise.allSettled(
				[...pids].map(async (pid) => {
					await stopProcessGroup(pid, deadline);

					// Forget exited groups so later cleanups skip them.
					pids.delete(pid);
				})
			);
			const errors = results
				.filter((result) => result.status === 'rejected')
				.map((result) => result.reason as unknown);

			if (errors.length > 0) {
				throw new AggregateError(
					errors,
					'Failed to stop the test processes'
				);
			}
		})();
		shutdowns.set(directory, shutdown);
	}

	await shutdown;
}

export async function createTestDirectory(): Promise<
	AsyncDisposable & { path: string }
> {
	const directory = await mkdtempDisposable(join(tmpdir(), 'domfiles-sync-'));

	return {
		path: directory.path,
		async [Symbol.asyncDispose]() {
			await stopProcessGroups(directory.path);
			await directory.remove();
		},
	};
}

export async function runCommand(
	directory: string,
	command: string,
	params: string[],
	env: Record<string, string> = {}
): Promise<CommandResult> {
	return startCommand(directory, command, params, env).done;
}

export function startCommand(
	directory: string,
	command: string,
	params: string[],
	env: Record<string, string> = {},
	checkout = 'domfiles'
): RunningCommand {
	const child = spawn(
		join(directory, checkout, 'home/.local/bin', command),
		params,
		{
			cwd: directory,
			detached: true,
			env: {
				COMMAND_LOG: join(directory, 'commands.log'),
				HOME: join(directory, 'home'),
				PATH: fixturePath(directory),
				// Keep macOS `sh` from filling in the login shell.
				SHELL: '/bin/sh',
				...env,
			},
			stdio: ['ignore', 'pipe', 'pipe'],
		}
	);
	const { pid } = child;

	if (pid !== undefined) {
		const pids = processGroups.get(directory);

		// The next shutdown must include the new process group.
		shutdowns.delete(directory);

		if (pids) {
			pids.add(pid);
		} else {
			processGroups.set(directory, new Set([pid]));

			// Register the directory’s shared cleanup hook before the first
			// `await` so it runs even if the test times out.
			onTestFinished(async () => {
				await stopProcessGroups(directory);
			});
		}
	}

	let stderr = '';
	let stdout = '';

	child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
		stderr += chunk;
	});
	child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
		stdout += chunk;
	});

	// Resolve only once the command has exited and closed its output.
	const exit = new Promise<number | undefined>((resolve, reject) => {
		child.on('close', (status) => {
			resolve(status ?? undefined);
		});
		child.on('error', reject);
	});
	const done = (async () => {
		const status = await exit;
		const output = normalizeOutput(stdout, directory);

		return {
			commands: normalizeOutput(
				await readFile(join(directory, 'commands.log'), 'utf8'),
				directory
			),
			status,
			stderr: normalizeOutput(stderr, directory),
			stdout: output,
		};
	})();

	// Treat a rejection as handled until the test awaits it.
	/* oxlint-disable-next-line promise/prefer-await-to-then */
	done.catch(() => undefined);

	return {
		done,
		pid,
		stderr: () => normalizeOutput(stderr, directory),
		stdout: () => normalizeOutput(stdout, directory),
	};
}

export function runGit(cwd: string, params: string[], input?: string): string {
	const result = spawnSync('git', params, {
		cwd,
		encoding: 'utf8',
		env: { ...GIT_ENV, PATH: process.env.PATH ?? '' },
		input,
	});

	if (result.status !== 0) {
		throw new Error(result.stderr);
	}

	return result.stdout;
}

export async function createUpstreamFixture(
	directory: string,
	branch: string
): Promise<UpstreamFixture> {
	const checkout = join(directory, 'domfiles');
	const upstream = join(directory, 'upstream.git');
	const update = join(directory, 'update');

	await rm(join(directory, 'stubs/git'));
	runGit(checkout, ['init', '--quiet', `--initial-branch=${branch}`]);
	runGit(checkout, ['add', '--all']);
	runGit(checkout, ['commit', '--quiet', '--message=foo']);
	runGit(directory, ['clone', '--quiet', '--bare', checkout, upstream]);
	runGit(checkout, ['remote', 'add', 'origin', upstream]);
	runGit(checkout, ['fetch', '--quiet', 'origin']);
	runGit(checkout, [
		'branch',
		'--quiet',
		`--set-upstream-to=origin/${branch}`,
	]);
	runGit(directory, ['clone', '--quiet', upstream, update]);

	return { checkout, upstream, update };
}

// A shell may print a notice when a signal kills a command it is waiting for.
// Match the whole line to keep other diagnostics that mention the signal. Dash
// on Linux prints just `Terminated`, and Bash on macOS prints `Terminated: 15`.
// Bash may also report the script, line number, process ID, and command. The
// shell may print nothing if the signal arrives between commands.
export function omitSignalNotices(output: string): string {
	const notice = String.raw`(?:Hangup|Killed|Quit|Terminated)(?:: \d+)?(?: \(core dumped\))?`;

	return output.replaceAll(
		new RegExp(
			String.raw`^(?:.+: line \d+: +\d+ ${notice} .*|${notice})\n`,
			'gm'
		),
		''
	);
}

function lines(text: string, prefix: string): string[] {
	return text.split('\n').filter((line) => line.startsWith(prefix));
}

export async function readLog(path: string): Promise<string[]> {
	const content = await readFile(path, 'utf8');

	return content.split('\n').filter(Boolean);
}

export function stageEvents(lines: string[]): string[] {
	return lines.filter((line) => /^(?:end|start) /.test(line));
}

export async function waitForLine(path: string, line: string): Promise<void> {
	await vi.waitFor(
		async () => {
			await expect(readLog(path)).resolves.toContain(line);
		},
		{ interval: 50, timeout: LOCK_TEST_TIMEOUT }
	);
}

export function listChildProcesses(pid: number): number[] {
	const result = spawnSync('ps', ['-A', '-o', 'pid=,ppid='], {
		encoding: 'utf8',
	});

	return result.stdout
		.split('\n')
		.map((line) => line.trim().split(/\s+/).map(Number))
		.flatMap(([child, parent]) =>
			parent === pid && child !== undefined ? [child] : []
		);
}

export async function readSyncHolder(directory: string): Promise<number> {
	const content = await readFile(
		join(directory, 'home/.local/state/domfiles/run'),
		'utf8'
	);

	return Number(content.split('\n', 1)[0]?.split(' ')[1]);
}

export async function waitForOutput(
	run: { stdout: () => string },
	text: string,
	timeout = LOCK_TEST_TIMEOUT
): Promise<void> {
	await vi.waitFor(
		() => {
			expect(run.stdout()).toContain(text);
		},
		{ interval: 50, timeout }
	);
}

export function numberedLines(first: string, last: string): string {
	const lines = Array.from({ length: 18 }, (_, index) => `${index + 2}`);

	return `${[first, ...lines, last].join('\n')}\n`;
}

// Recovery must preserve staged, unstaged, and untracked changes and a stash
// entry. Start `master` one commit ahead of its upstream and one behind.
export async function createRecoveryFixture(
	directory: string
): Promise<string> {
	await createFixture(directory);

	const checkout = join(directory, 'domfiles');

	await writeFile(join(checkout, 'foo'), numberedLines('1', '20'));
	await writeFile(join(checkout, 'bar'), 'bar\n');
	await writeFile(join(checkout, 'baz'), 'baz\n');
	await writeFile(join(checkout, 'grault'), 'grault\n');
	await mkdir(join(checkout, 'garply'));
	await writeFile(join(checkout, 'garply/waldo'), 'waldo\n');

	const { update } = await createUpstreamFixture(directory, 'master');

	await writeExecutable(join(directory, 'stubs/git'), GIT_GATE_STUB);
	await writeFile(join(update, 'foo'), numberedLines('1', 'twenty'));
	await writeFile(join(update, 'qux'), 'qux\n');
	runGit(update, ['add', '--all']);
	runGit(update, ['commit', '--quiet', '--message=bar']);
	runGit(update, ['push', '--quiet']);
	await writeFile(join(checkout, 'quux'), 'quux\n');
	runGit(checkout, ['add', 'quux']);
	runGit(checkout, ['commit', '--quiet', '--message=baz']);
	await writeFile(join(checkout, 'bar'), 'corge\n');
	runGit(checkout, ['stash', 'push', '--quiet', '--message=foo']);
	await writeFile(join(checkout, 'foo'), numberedLines('one', '20'));
	runGit(checkout, ['add', 'foo']);
	await writeFile(join(checkout, 'bar'), 'grault\n');
	await writeFile(join(checkout, 'baz'), 'garply\n');
	runGit(checkout, ['add', 'baz']);
	await writeFile(join(checkout, 'baz'), 'waldo\n');
	await writeFile(join(checkout, 'fred'), 'fred\n');

	return checkout;
}

export function readCheckoutState(checkout: string): CheckoutState {
	return {
		branch: runGit(checkout, ['rev-parse', '--symbolic-full-name', 'HEAD']),
		commits: runGit(checkout, ['log', '--format=%H %s']),
		index: runGit(checkout, ['ls-files', '--stage']),
		stashes: runGit(checkout, ['stash', 'list', '--format=%H']),
		status: runGit(checkout, [
			'status',
			'--porcelain',
			'--untracked-files=all',
		]),
		worktree: runGit(checkout, ['diff']),
	};
}

export async function readUpdatedState(
	checkout: string
): Promise<UpdatedState> {
	return {
		branch: runGit(checkout, ['symbolic-ref', 'HEAD']),
		commits: runGit(checkout, ['log', '--format=%s']),
		files: {
			bar: await readFile(join(checkout, 'bar'), 'utf8'),
			baz: await readFile(join(checkout, 'baz'), 'utf8'),
			foo: await readFile(join(checkout, 'foo'), 'utf8'),
			stagedBaz: runGit(checkout, ['show', ':baz']),
			stagedFoo: runGit(checkout, ['show', ':foo']),
		},
		status: runGit(checkout, [
			'status',
			'--porcelain',
			'--untracked-files=all',
		]),
	};
}

export async function readUpdateId(checkout: string): Promise<string> {
	const result = spawnSync(
		'sh',
		[
			'-c',
			String.raw`printf "%s" "$1" | cksum | awk "{ print \$1 \"-\" \$2 }"`,
			'sh',
			await realpath(checkout),
		],
		{ encoding: 'utf8' }
	);

	return result.stdout.trim();
}

export async function readUpdateLeftovers(
	directory: string,
	checkout: string
): Promise<UpdateLeftovers> {
	const entries = await readdir(
		join(directory, 'home/.local/state/domfiles')
	);
	const worktrees = runGit(checkout, ['worktree', 'list', '--porcelain']);

	return {
		files: entries.filter(
			(entry) =>
				entry.startsWith('update-') &&
				!entry.endsWith('.lock') &&
				!entry.endsWith('.tmp')
		),
		refs: runGit(checkout, ['for-each-ref', 'refs/domfiles-sync/']),
		worktrees: lines(worktrees, 'worktree ').length,
	};
}

export async function readUpdatePhase(
	directory: string,
	checkout: string
): Promise<string | undefined> {
	const marker = await readFile(
		join(
			directory,
			'home/.local/state/domfiles',
			`update-${await readUpdateId(checkout)}`
		),
		'utf8'
	);

	return marker.split('\n')[2];
}

export async function startGatedSync(
	directory: string,
	params: string[],
	gate: string,
	name = 'gate',
	env: Record<string, string> = {}
): Promise<GatedSync> {
	const log = join(directory, `${name}.log`);
	const release = join(directory, `${name}.release`);

	await writeFile(log, '');

	const run = startCommand(directory, 'domfiles', params, {
		...GIT_ENV,
		...env,
		GIT_GATE: gate,
		GIT_GATE_LOG: log,
		GIT_GATE_RELEASE: release,
	});

	await vi.waitFor(
		async () => {
			const content = await readLog(log);

			expect(content).toHaveLength(1);
		},
		{ interval: 50, timeout: RECOVERY_TEST_TIMEOUT }
	);

	return {
		release: async () => {
			await writeFile(release, '');
		},
		run,
	};
}

// Pause sync at Git command `gate`, then send `signal` to the sync process or
// its whole process group, as the case requires.
export async function interruptSync(
	directory: string,
	params: string[],
	gate: string,
	{ signal, target }: Interruption,
	name = 'gate'
): Promise<GatedSync> {
	const gated = await startGatedSync(directory, params, gate, name);
	const pid = gated.run.pid ?? 0;

	process.kill(target === 'group' ? -pid : pid, signal);

	return gated;
}

// Log the first call with an argument matching `pattern` to `FAILURE_LOG` and
// exit with status 2. All other calls run the command from the rest of `PATH`.
export function createArgumentFailureStub(pattern: string): string {
	return `#!/bin/sh
PATH="\${PATH#*:}"

if [ ! -s "$FAILURE_LOG" ]; then
  for param do
    case "$param" in
      ${pattern})
        printf '%s\\n' "\${0##*/} $*" >> "$FAILURE_LOG"
        exit 2
        ;;
    esac
  done
fi

exec "\${0##*/}" "$@"
`;
}

// Each case can install a command stub or supply Git failure patterns. The test
// uses the returned environment to run sync and the logs to check the failures.
export async function injectFailure(
	directory: string,
	failure?: Failure
): Promise<InjectedFailure> {
	const commandLog = join(directory, 'git.log');
	const failureLog = join(directory, 'failures.log');
	const patterns = failure && 'git' in failure ? failure.git : [];

	await writeFile(commandLog, '');
	await writeFile(failureLog, '');

	if (failure && 'stub' in failure) {
		await writeExecutable(
			join(directory, 'stubs', failure.command),
			failure.stub
		);
	}

	return {
		env: {
			...GIT_ENV,
			FAILURE_LOG: failureLog,
			GIT_COMMAND_LOG: commandLog,
			GIT_FAILURES: patterns.join('\n'),
		},
		failures: failure && 'stub' in failure ? 1 : patterns.length,
		readCommands: async () => readFile(commandLog, 'utf8'),
		readFailures: async () => readLog(failureLog),
	};
}

// Save the original modes before changing paths under `checkout` so the test
// can restore their permissions during cleanup.
export async function restrictModes(
	checkout: string,
	modes: Array<{ mode: number; path: string }> = []
): Promise<() => Promise<void>> {
	const originals: Array<{ mode: number; path: string }> = [];

	for (const { mode, path } of modes) {
		const stats = await lstat(join(checkout, path));

		originals.unshift({ mode: stats.mode % 0o10000, path });
		await chmod(join(checkout, path), mode);
	}

	return async () => {
		for (const { mode, path } of originals) {
			await chmod(join(checkout, path), mode);
		}
	};
}

export async function pushUpstreamChange(
	directory: string,
	change: (update: string) => Promise<void>
): Promise<void> {
	const update = join(directory, 'update');

	await change(update);
	runGit(update, ['add', '--all']);
	runGit(update, ['commit', '--quiet', '--message=qux']);
	runGit(update, ['push', '--quiet']);
}
