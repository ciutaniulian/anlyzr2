package dev.anlyzr.controlplane;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface TaskDependencyRepository extends JpaRepository<TaskDependency, TaskDependencyId> {
    List<TaskDependency> findByTaskId(String taskId);
}
