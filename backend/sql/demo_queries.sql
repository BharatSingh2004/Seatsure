-- ===========================================================================
-- DE video demo queries. Open a console with:   psql -d event_booking
-- then copy/paste a section, or run the whole file: \i sql/demo_queries.sql
-- ===========================================================================

-- ---------------------------------------------------------------- Q1 -------
-- Sample data
SELECT id, name, email, role, left(password_hash, 20) || '...' AS password_hash FROM users;
SELECT id, title, starts_at, price, total_seats, seats_left, status FROM events ORDER BY starts_at LIMIT 5;

-- Most frequent operation #1: the events list page (filters + sort + page)
SELECT e.id, e.title, e.starts_at, e.price, e.seats_left, v.name AS venue, v.city
FROM events e JOIN venues v ON v.id = e.venue_id
WHERE e.status = 'APPROVED' AND e.starts_at >= now() AND lower(v.city) = 'hyderabad'
ORDER BY e.starts_at ASC
LIMIT 10 OFFSET 0;

-- Most frequent operation #2: the seat map of one event
SELECT id, label, status FROM seats WHERE event_id = 1 ORDER BY row_label, seat_no;

-- Most frequent operation #3: "my bookings" for one user
SELECT b.id, e.title, b.status, b.total_amount, b.created_at
FROM bookings b JOIN events e ON e.id = b.event_id
WHERE b.user_id = 4 ORDER BY b.created_at DESC;

-- ---------------------------------------------------------------- Q2 -------
-- Schema:  \d users   \d events   \d seats   \d bookings   \d booking_seats   \d payments
-- M:N bookings <-> seats is resolved by booking_seats (composite PK booking_id, seat_id).
-- One query that reads across the main relationships:
SELECT u.name AS customer, e.title AS event, v.city,
       b.id AS booking_id, b.status,
       string_agg(s.label, ', ' ORDER BY s.label) AS seats,
       p.method, p.status AS payment_status, b.total_amount
FROM bookings b
JOIN users u          ON u.id = b.user_id
JOIN events e         ON e.id = b.event_id
JOIN venues v         ON v.id = e.venue_id
JOIN booking_seats bs ON bs.booking_id = b.id
JOIN seats s          ON s.id = bs.seat_id
LEFT JOIN payments p  ON p.booking_id = b.id
GROUP BY u.name, e.title, v.city, b.id, p.method, p.status
ORDER BY b.id
LIMIT 10;

-- ---------------------------------------------------------------- Q3 -------
-- Denormalized column: events.seats_left. Its "true" value can be derived:
-- this query must return ZERO rows (stored counter == real count).
SELECT e.id, e.title, e.seats_left AS stored,
       count(*) FILTER (WHERE s.status = 'AVAILABLE') AS actual
FROM events e JOIN seats s ON s.event_id = e.id
GROUP BY e.id
HAVING e.seats_left <> count(*) FILTER (WHERE s.status = 'AVAILABLE');

-- ---------------------------------------------------------------- Q4 -------
-- Each of these is REJECTED by the database (run them one at a time):
UPDATE events SET seats_left = -1 WHERE id = 1;                -- CHECK events_seats_left_non_negative
UPDATE events SET seats_left = total_seats + 5 WHERE id = 1;   -- CHECK events_seats_left_lte_total
INSERT INTO seats (event_id, label, row_label, seat_no) VALUES (1, 'A1', 'A', 1);  -- UNIQUE (event_id, label)
INSERT INTO bookings (user_id, event_id, total_amount) VALUES (9999, 1, 100);    -- FOREIGN KEY user_id
INSERT INTO users (name, email, password_hash) VALUES ('X', 'alice@demo.com', 'x'); -- UNIQUE email
INSERT INTO users (name, email, password_hash) VALUES ('X', 'UPPER@demo.com', 'x'); -- CHECK lowercase email
DELETE FROM venues WHERE id = 1;                                 -- FK ON DELETE RESTRICT (events use it)
UPDATE bookings SET status = 'CANCELLED' WHERE id = 3;           -- CHECK cancelled_at must be set too

-- Manual locking demo with TWO psql windows (shows FOR UPDATE waiting):
--   Window 1:  BEGIN; SELECT * FROM events WHERE id = 1 FOR UPDATE;
--   Window 2:  BEGIN; SELECT * FROM events WHERE id = 1 FOR UPDATE;   -- hangs (waiting for the lock)
--   Window 1:  COMMIT;                                                -- window 2 continues now
--   Window 2:  COMMIT;
-- See who is waiting on whom (run in a third window while window 2 hangs):
SELECT pid, state, wait_event_type, wait_event, left(query, 60) AS query
FROM pg_stat_activity WHERE datname = 'event_booking' AND state <> 'idle';

SHOW default_transaction_isolation;  -- read committed

-- ---------------------------------------------------------------- Q5 -------
-- All indexes:
SELECT tablename, indexname, indexdef FROM pg_indexes WHERE schemaname = 'public' ORDER BY tablename, indexname;

-- Query plans. With little data PostgreSQL may prefer a Seq Scan (cheaper on
-- tiny tables). Load bulk data first to see the indexes used:  \i sql/bulk_data.sql
EXPLAIN ANALYZE
SELECT id, title, starts_at FROM events
WHERE status = 'APPROVED' AND starts_at >= now()
ORDER BY starts_at LIMIT 10;                   -- uses events_status_starts_at_idx

EXPLAIN ANALYZE
SELECT e.id, e.title FROM events e JOIN venues v ON v.id = e.venue_id
WHERE v.city = 'Pune' AND e.status = 'APPROVED'; -- venues_city_idx + events_venue_id_idx

EXPLAIN ANALYZE
SELECT * FROM seats WHERE event_id = 1;        -- seats_event_id_label_key (unique index, leading column event_id)

-- Table sizes
SELECT relname AS table, n_live_tup AS rows, pg_size_pretty(pg_total_relation_size(relid)) AS size
FROM pg_stat_user_tables ORDER BY n_live_tup DESC;
