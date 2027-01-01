# Process Cleanup

If a process handle owns shutdown, declare the disposable directory first, then the handle with `await using`. The directory’s disposer still runs if the process disposer rejects. When one helper starts the processes, it can instead register each one with its directory. Have the directory’s disposer attempt every registered shutdown even if one fails, wait for all outcomes, and report any failures. In either case, keep the directory if a writer may still be alive.

When stopping a test-owned child or process group, set a deadline within the available test or hook time. If the child or any group member can ignore `SIGTERM`, use `SIGKILL` immediately or after a short grace period. Fail cleanup if you can’t confirm shutdown by the deadline.

For a test-owned process group, send the chosen signal to the whole group and wait for every member to exit, even if the group leader exits first. If members can fork during shutdown, repeat the signal at short intervals until the group is gone.

If a process or writing descendant could still be running when the test times out, also register shutdown with `onTestFinished` as soon as the process starts. Have the hook and the disposer share one shutdown operation. Overlapping calls must await the same result. For processes already confirmed to have exited, reuse that result without signaling again.

When testing timeout cleanup, verify that the child exits before cleanup returns and within the hook’s deadline. An abort request or a rejected promise alone doesn’t establish that the child exited. On platforms where a child can ignore `SIGTERM`, use one that does. Wait for it to confirm that its signal handler is active before triggering the timeout.
