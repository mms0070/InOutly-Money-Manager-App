package com.musab.inoutly.backup;

/** A backup failure with a user-friendly message and whether retrying may help. */
final class BackupException extends Exception {

    final boolean retry;

    BackupException(String message, boolean retry) {
        super(message);
        this.retry = retry;
    }
}
