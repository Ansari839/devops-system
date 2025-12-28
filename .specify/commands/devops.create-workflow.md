# Skill: devops.create-workflow

Create a new workflow in the Agentic DevOps System.

## Usage

```
/devops.create-workflow --name <name> --environment <env> [--branch <branch>]
```

## Parameters

- `--name`: Human-readable workflow name (required)
- `--environment`: Target environment - sandbox, staging, or production (required)
- `--branch`: Git branch name (default: current branch)
- `--tasks`: Comma-separated task types (interactive if not provided)

## Actions

1. Validate environment access for current user role
2. Prompt for task selection if not provided
3. Create workflow via POST /api/workflows
4. Return workflow ID and status

## Interactive Flow

```
? Select environment:
  > sandbox
    staging
    production

? Add tasks (space to select, enter to confirm):
  [X] build_image
  [ ] push_image
  [X] kubectl_apply
  [ ] rollback
  [ ] validate_report

? Require approval for production tasks? (Y/n)
```

## Output

```
Created workflow: test-deploy-123
ID: <uuid>
Environment: sandbox
Tasks:
  1. build_image (builder)
  2. kubectl_apply (deployer)

Run `/devops.start-workflow <id>` to begin execution.
```

## Error Handling

- 400: "Invalid workflow configuration"
- 403: "Insufficient permissions for this environment"
