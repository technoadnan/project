-- A cleaned-up copy of the live data. The tables come from app/db.py.
INSERT INTO sessions (id, title, starts_at, capacity, reserved) VALUES
    (1, 'Sourdough for beginners', 2000000000, 4, 4),
    (2, 'Life drawing', 2000090000, 2, 3),
    (3, 'Bicycle repair', 2000180000, 5, -1),
    (4, 'Pottery', 2000270000, 6, 6),
    (5, 'Choir taster', 2000360000, 10, 2);
INSERT INTO reservations (id, session_id, user_id, status, created_at, cancelled_at) VALUES
    (1, 1, 'u_ada', 'confirmed', 1000, NULL),
    (2, 1, 'u_bob', 'confirmed', 1010, 1500),
    (3, 1, 'u_cy', 'confirmed', 1020, NULL),
    (4, 1, 'u_dee', 'confirmed', 1030, NULL),
    (5, 2, 'u_ada', 'confirmed', 1040, NULL),
    (6, 2, 'u_eve', 'confirmed', 1050, NULL),
    (7, 3, 'u_gus', 'confirmed', 1060, 1700),
    (8, 3, 'u_hal', 'confirmed', 1070, NULL),
    (9, 4, 'u_ida', 'confirmed', 1080, NULL),
    (10, 4, 'u_ida', 'confirmed', 1080, NULL),
    (11, 4, 'u_ida', 'confirmed', 1081, NULL),
    (12, 4, 'u_jon', 'confirmed', 1081, NULL),
    (13, 2, 'u_fay', 'confirmed', 1082, NULL),
    (14, 5, 'u_ada', 'confirmed', 1090, NULL),
    (15, 5, 'u_kim', 'cancelled', 1100, 1800),
    (16, 5, 'u_bob', 'confirmed', 1110, NULL);
