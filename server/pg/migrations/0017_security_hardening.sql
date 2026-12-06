-- Security hardening (2026-12): name changes are counted, look-alike names are found quickly,
-- chat limits and clean-up read by sender and by time, reports are counted per reporter.
CREATE TABLE nickname_changes (
 owner TEXT PRIMARY KEY NOT NULL,
 window_at BIGINT NOT NULL,
 changes BIGINT NOT NULL
);
CREATE INDEX nicknames_skeleton ON nicknames(REPLACE(REPLACE(REPLACE(name_key,' ',''),'_',''),'-',''));
CREATE INDEX chat_sender_time ON chat_messages(sender,sent_at);
CREATE INDEX chat_age ON chat_messages(sent_at);
CREATE INDEX chat_reports_reporter ON chat_reports(reporter,created_at);
