-- Adds 2,000 venues in 50 cities and 100,000 extra events (no seats) so EXPLAIN ANALYZE shows real index use.
-- FOR THE Q5 DEMO ONLY. Restore clean demo data afterwards with:  npm run seed
-- Run:  psql -d event_booking -f sql/bulk_data.sql
INSERT INTO venues (name, address, city, capacity)
SELECT 'Bulk Hall ' || g, 'Street ' || g,
       CASE WHEN g % 50 < 6
            THEN (ARRAY['Hyderabad','Bengaluru','Mumbai','Delhi','Chennai','Pune'])[1 + g % 50]
            ELSE 'Town ' || (g % 50) END,
       1000
FROM generate_series(1, 2000) g
ON CONFLICT DO NOTHING;

INSERT INTO events (title, description, category, starts_at, price, total_seats, seats_left, status, venue_id, organiser_id, updated_at)
SELECT 'Bulk event ' || g, '', (ARRAY['Music','Tech','Arts','Comedy'])[1 + g % 4],
       now() - interval '365 days' + (g % 1095) * interval '1 day',
       (g % 20) * 100, 100, 100,
       (ARRAY['APPROVED','APPROVED','APPROVED','PENDING','CANCELLED']::"EventStatus"[])[1 + g % 5],
       1 + g % (SELECT count(*) FROM venues)::int,
       2, now()
FROM generate_series(1, 100000) g;

ANALYZE;  -- refresh planner statistics
SELECT count(*) AS events FROM events;
