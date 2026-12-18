# Process Cleanup

If a process handle owns shutdown, declare the disposable directory first, then the handle with `await using`. The directory’s disposer still runs if the process disposer rejects. When one helper starts the processes, it can instead register each one with its directory. Have the directory’s disposer attempt every registered shutdown even if one fails, wait for all outcomes, and report any failures. In either case, keep the directory if a writer may still be alive.

If members of a test-owned process group can fork during shutdown, repeat the termination signal at short intervals until the group is gone. Set a deadline within the available test or hook time and fail cleanup if the group still exists at that point.

If a process or writing descendant could still be running when the test times out, also register shutdown with `onTestFinished` as soon as the process starts. Have the hook and the disposer share one shutdown operation. Overlapping calls must await the same result. For processes already confirmed to have exited, reuse that result without signaling again.
