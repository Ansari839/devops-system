# Skill: workflow.resume

Resume a paused workflow in the Agentic DevOps System.

## Usage

```
/workflow.resume <workflow-id> [--comments <reason>]
```

## Parameters

- `workflow-id`: UUID of the paused workflow
- `--comments`: Reason for resuming (required for production)

## Actions

1. Verify workflow is in 'paused' state
2. Check user has appropriate role (varies by environment)
3. Verify error is recoverable (if paused due to error)
4. Call POST /api/workflows/{id}/resume
5. Stream workflow progress

## Authorization

| Environment | Minimum Role |
|-------------|--------------|
| sandbox | observer |
| staging | operator |
| production | orchestrator_approver |

## Output

```
Resuming workflow: test-deploy-123

Previous State:
  Status: paused
  Paused Task: build_image
  Error: NETWORK_TIMEOUT - Connection timed out
  Recoverable: Yes

Comments: Network issue resolved, retrying

[2/3] build_image (builder)
  Retrying (attempt 2/3)...
  Building Dockerfile...
  ✓ Completed (52s)

Workflow resumed and continuing...
```

## Error Handling

- 400: "Workflow is not in paused state"
- 400: "Non-recoverable error - cannot resume"
- 403: "Insufficient role for this environment"
- 404: "Workflow not found"
