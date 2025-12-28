# Skill: devops.agents

View status of all registered agents in the system.

## Usage

```
/devops.agents [--type <agent-type>] [--status <status>]
```

## Parameters

- `--type`: Filter by agent type (orchestrator, builder, deployer, etc.)
- `--status`: Filter by status (idle, busy, offline, error)

## Actions

1. Query GET /api/agents
2. Display agent grid with status indicators
3. Show health statistics

## Output

```
Agent Status

Summary:
  Total: 7
  Idle: 5
  Busy: 2
  Offline: 0
  Error: 0
  Health: 100%

┌──────────────────┬────────┬──────────┬────────────────┐
│ Agent            │ Status │ Version  │ Current Task   │
├──────────────────┼────────┼──────────┼────────────────┤
│ orchestrator     │ ✓ idle │ 1.0.0    │ -              │
│ builder          │ ● busy │ 1.0.0    │ build_image    │
│ deployer         │ ● busy │ 1.0.0    │ kubectl_apply  │
│ validator        │ ✓ idle │ 1.0.0    │ -              │
│ monitor          │ ✓ idle │ 1.0.0    │ -              │
│ auditor          │ ✓ idle │ 1.0.0    │ -              │
│ notifier         │ ✓ idle │ 1.0.0    │ -              │
└──────────────────┴────────┴──────────┴────────────────┘

Legend: ✓ idle  ● busy  ○ offline  ✗ error
```

## Error Handling

- 500: "Failed to fetch agent status"
