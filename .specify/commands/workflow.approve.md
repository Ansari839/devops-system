# Skill: workflow.approve

Approve or reject a pending approval request.

## Usage

```
/workflow.approve <approval-id> [--reject] [--comments <reason>]
```

## Parameters

- `approval-id`: UUID of the approval request
- `--reject`: Reject instead of approve
- `--comments`: Required comment explaining decision

## Actions

1. Fetch approval details
2. Display context (workflow, task, environment)
3. Verify user has required role
4. Submit decision via POST /api/approvals/{id}/decide
5. Resume workflow if approved

## Authorization

| Gate Type | Required Role |
|-----------|---------------|
| production_deploy | orchestrator_approver |
| infrastructure_destroy | platform_owner |
| secrets_rotation | platform_owner |
| database_migration | orchestrator_approver |
| pr_merge | orchestrator_approver |
| workflow_resume | operator |

## Output

```
Approval Request: prod-deploy-gate-123

Workflow: deploy-to-prod
Environment: production
Gate: production_deploy
Task: kubectl_apply
Requested: 2025-01-15 10:30:00 UTC
Requested By: dev-user

Changes:
  - Manifest: k8s/production/deployment.yaml
  - Image: myapp:v2.0.0
  - Replicas: 3

? Decision: (A)pprove / (R)eject: A
? Comments: Reviewed deployment manifest, changes approved.

Decision recorded: APPROVED
Workflow resuming...
```

## Error Handling

- 400: "Approval is not in pending state"
- 400: "Comments required for all decisions"
- 403: "Role '...' cannot approve '...' gates"
- 404: "Approval not found"
