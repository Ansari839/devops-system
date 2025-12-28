# Skill: workflow.start

Start a pending workflow in the Agentic DevOps System.

## Usage

```
/workflow.start <workflow-id>
```

## Parameters

- `workflow-id`: UUID of the workflow to start

## Actions

1. Verify workflow is in 'pending' state
2. Check user has operator role or higher
3. Call POST /api/workflows/{id}/start
4. Stream workflow progress updates

## Output

```
Starting workflow: test-deploy-123

[1/3] build_image (builder)
  Starting...
  Building Dockerfile...
  Image built: myapp:v1.2.3
  ✓ Completed (45s)

[2/3] kubectl_apply (deployer)
  Starting...
  Applying manifest: k8s/deployment.yaml
  ✓ Completed (12s)

[3/3] validate_report (validator)
  Starting...
  ✓ Completed (2s)

Workflow completed successfully!
Duration: 59s
```

## Error Handling

- 400: "Workflow is not in pending state"
- 403: "Insufficient permissions"
- 404: "Workflow not found"
