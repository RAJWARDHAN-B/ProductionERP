-- SQL script to add telegram_chat_id to user_approvals table
ALTER TABLE user_approvals
ADD COLUMN telegram_chat_id VARCHAR(255);
