-- 009: the team space: a notice board (with comments) and a team chat.
-- Everything belongs to one contractor's team, so teams never see each other.

CREATE TABLE notices (
  notice_id     SERIAL PRIMARY KEY,
  contractor_id INT NOT NULL REFERENCES contractors(contractor_id),
  author_id     INT NOT NULL REFERENCES users(user_id),
  title         VARCHAR(100) NOT NULL,
  body          VARCHAR(1000) NOT NULL,
  photo_type    VARCHAR(40),
  photo         BYTEA,
  pinned        BOOLEAN NOT NULL DEFAULT false,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX notices_team ON notices (contractor_id, pinned DESC, created_at DESC);

CREATE TABLE notice_comments (
  comment_id  SERIAL PRIMARY KEY,
  notice_id   INT NOT NULL REFERENCES notices(notice_id) ON DELETE CASCADE,
  author_id   INT NOT NULL REFERENCES users(user_id),
  body        VARCHAR(500) NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX notice_comments_notice ON notice_comments (notice_id, created_at);

CREATE TABLE chat_messages (
  message_id    SERIAL PRIMARY KEY,
  contractor_id INT NOT NULL REFERENCES contractors(contractor_id),
  author_id     INT NOT NULL REFERENCES users(user_id),
  body          VARCHAR(1000),
  photo_type    VARCHAR(40),
  photo         BYTEA,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (body IS NOT NULL OR photo IS NOT NULL)
);
CREATE INDEX chat_team ON chat_messages (contractor_id, message_id);

-- When each person last looked, for the "new" badges in the menu
CREATE TABLE team_seen (
  user_id         INT PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
  notices_seen_at TIMESTAMPTZ,
  chat_seen_at    TIMESTAMPTZ
);
