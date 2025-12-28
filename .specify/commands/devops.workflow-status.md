# Skill: devops.workflow-status

Check the status of a workflow in the Agentic DevOps System.

## Usage

```
/devops.workflow-status <workflow-id>
```

## Parameters

- `workflow-id`: UUID of the workflow to check

## Actions

1. Query GET /api/workflows/{workflow-id}
2. Display workflow status, environment, and current task
3. If running, show task progress
4. If failed, show error details
5. If paused, show resume options

## Output

```
Workflow: <name>
ID: <uuid>
Status: <pending|running|paused|completed|failed|aborted>
Environment: <sandbox|staging|production>
Branch: <branch>
Started: <timestamp>
Tasks: <completed>/<total>

Current Task: <task-type> (<agent>)
Progress: [=======>   ] 70%
```

## Error Handling

- 404: "Workflow not found"
- 500: "Failed to fetch workflow status"
