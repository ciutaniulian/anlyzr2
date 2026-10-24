package dev.anlyzr.domain.subscription;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface StripeEventRepository extends JpaRepository<StripeEventRecord, String> {
    Optional<StripeEventRecord> findById(String id);
}
