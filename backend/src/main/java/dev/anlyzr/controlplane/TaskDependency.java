package dev.anlyzr.controlplane;

import jakarta.persistence.*;

@Entity
@Table(name = "agent_task_dependencies")
@IdClass(TaskDependencyId.class)
public class TaskDependency {
    @Id @Column(name = "task_id") private String taskId;
    @Id @Column(name = "depends_on_task_id") private String dependsOnTaskId;
    public TaskDependency() { }
    public TaskDependency(String taskId, String dependsOnTaskId) { this.taskId = taskId; this.dependsOnTaskId = dependsOnTaskId; }
    public String getTaskId() { return taskId; }
    public String getDependsOnTaskId() { return dependsOnTaskId; }
}
