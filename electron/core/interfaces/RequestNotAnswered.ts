export type NotAnsweredReason = 'shutdown' | 'timeout' | 'exited';

const MESSAGES: Record<NotAnsweredReason, string> = {
    shutdown: 'Shutdown',
    timeout: 'Timeout',
    exited: 'Python process exited unexpectedly',
};

/**
 * The AI engine gave no answer to a request: the app is closing, the engine stopped, or the time ran out. It says nothing
 * about the item that was asked about, so whoever asked must leave that item as it was, to be done again later.
 * An error the engine answered with is not one of these.
 */
export class RequestNotAnswered extends Error {
    constructor(readonly reason: NotAnsweredReason) {
        super(MESSAGES[reason]);
        this.name = 'RequestNotAnswered';
    }
}
