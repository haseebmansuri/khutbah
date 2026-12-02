-- Sign-in codes remember (as a keyed hash) the network that asked, so the hourly cap can count
-- per address and network; a stranger asking for someone's codes can't use up their allowance.
alter table sign_in_codes add column ip_hash text;
-- A paused broadcast stays paused after a server restart.
alter table live_sessions add column on_hold boolean not null default false;
