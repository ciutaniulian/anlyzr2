package dev.anlyzr.domain.user;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface McpDeviceAuthChallengeRepository extends JpaRepository<McpDeviceAuthChallenge, String> {
    Optional<McpDeviceAuthChallenge> findByUserCode(String userCode);

    Optional<McpDeviceAuthChallenge> findByDeviceCodeHash(String deviceCodeHash);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from McpDeviceAuthChallenge c where c.userCode = :userCode")
    Optional<McpDeviceAuthChallenge> findByUserCodeForUpdate(@Param("userCode") String userCode);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from McpDeviceAuthChallenge c where c.deviceCodeHash = :deviceCodeHash")
    Optional<McpDeviceAuthChallenge> findByDeviceCodeHashForUpdate(@Param("deviceCodeHash") String deviceCodeHash);
}
