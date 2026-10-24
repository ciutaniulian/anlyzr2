package dev.anlyzr.controlplane;

import java.io.Serializable;

public class TaskDependencyId implements Serializable {
    private String taskId;
    private String dependsOnTaskId;
    public TaskDependencyId() { }
    public TaskDependencyId(String taskId, String dependsOnTaskId) { this.taskId = taskId; this.dependsOnTaskId = dependsOnTaskId; }
    @Override public boolean equals(Object value) { return value instanceof TaskDependencyId other && java.util.Objects.equals(taskId, other.taskId) && java.util.Objects.equals(dependsOnTaskId, other.dependsOnTaskId); }
    @Override public int hashCode() { return java.util.Objects.hash(taskId, dependsOnTaskId); }
}
