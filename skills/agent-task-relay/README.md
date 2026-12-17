[![](https://skills.sh/b/porada/domfiles)](https://www.skills.sh/porada/domfiles/agent-task-relay)

# agent-task-relay

Moving work between agent threads shouldn’t mean losing context or inadvertently changing the agent’s authority.

This skill prepares general task assignments and evidence transfers, and validates independently supplied findings. It preserves context, evidence, authorization, and limits while leaving execution with the owning workflow. Communication within a coordinated review belongs to that review workflow.

## Install

```sh
npx skills add porada/domfiles --skill agent-task-relay
```

```sh
gh skill install porada/domfiles agent-task-relay
```

## Related

- [**agent-task-directories**](https://github.com/porada/domfiles/blob/master/skills/agent-task-directories/README.md)
- [**refine-agent-workflow**](https://github.com/porada/domfiles/blob/master/skills/refine-agent-workflow/README.md)
- [**subagent-review-flow**](https://github.com/porada/domfiles/blob/master/skills/subagent-review-flow/README.md)

## License

MIT © [Dom Porada](https://dom.engineering)
