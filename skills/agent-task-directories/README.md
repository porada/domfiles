[![](https://skills.sh/b/porada/domfiles)](https://www.skills.sh/porada/domfiles/agent-task-directories)

# agent-task-directories

Temporary agent files belong in designated task directories and should be cleaned up when no longer needed.

This skill defines task-specific directories for experiments, helper scripts, and notes, with clear rules for ownership, reuse, and cleanup. Agents can retain what they need and remove what they don’t without disturbing another task’s work.

## Install

```sh
npx skills add porada/domfiles --skill agent-task-directories
```

```sh
gh skill install porada/domfiles agent-task-directories
```

## Related

- [**agent-task-relay**](https://github.com/porada/domfiles/blob/master/skills/agent-task-relay/README.md)
- [**subagent-review-flow**](https://github.com/porada/domfiles/blob/master/skills/subagent-review-flow/README.md)

## License

MIT © [Dom Porada](https://dom.engineering)
