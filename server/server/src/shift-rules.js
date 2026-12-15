// The safety checks for putting a driver (and maybe a truck) on a shift.
// Used when allocating, editing a shift's date, planning a week and copying weeks,
// so every route follows exactly the same rules.
// "db" is either the pool or a client inside a transaction: both have .query().
// Returns null when it's fine, or a message saying why not.
export async function allocationProblem(db, { contractorId, driverId, truckId, date, excludeShiftId = 0 }) {
  const driver = await db.query(
    `SELECT u.full_name FROM drivers d JOIN users u ON u.user_id = d.user_id
      WHERE d.driver_id = $1 AND d.contractor_id = $2 AND d.driver_status = 'active'`,
    [driverId, contractorId]);
  if (!driver.rowCount) return 'Driver not found';
  const name = driver.rows[0].full_name;

  const away = await db.query(
    `SELECT 1 FROM driver_availability
      WHERE driver_id = $1 AND available_date = $2 AND availability_status = 'unavailable'`,
    [driverId, date]);
  if (away.rowCount) return `${name} is unavailable that day`;

  const busy = await db.query(
    `SELECT 1 FROM shift_assignments a JOIN shifts s ON s.shift_id = a.shift_id
      WHERE a.driver_id = $1 AND a.assignment_status = 'active' AND s.shift_status <> 'cancelled'
        AND s.shift_date = $2 AND s.shift_id <> $3`,
    [driverId, date, excludeShiftId]);
  if (busy.rowCount) return `${name} already has a shift that day`;

  if (truckId) {
    const truck = await db.query(
      `SELECT registration_number, truck_status FROM trucks WHERE truck_id = $1 AND contractor_id = $2`,
      [truckId, contractorId]);
    if (!truck.rowCount) return 'Truck not found';
    const { registration_number: rego, truck_status: status } = truck.rows[0];
    if (status !== 'active') return `Truck ${rego} is not available (in service or inactive)`;

    const booked = await db.query(
      `SELECT 1 FROM shift_assignments a JOIN shifts s ON s.shift_id = a.shift_id
        WHERE a.truck_id = $1 AND a.assignment_status = 'active' AND s.shift_status <> 'cancelled'
          AND s.shift_date = $2 AND s.shift_id <> $3`,
      [truckId, date, excludeShiftId]);
    if (booked.rowCount) return `Truck ${rego} is already booked that day`;
  }
  return null;
}

// After drivers are added or removed: "allocated" when full, otherwise "open"
export async function refreshStatus(db, shiftId) {
  await db.query(
    `UPDATE shifts s SET shift_status = CASE
        WHEN (SELECT count(*) FROM shift_assignments a
               WHERE a.shift_id = s.shift_id AND a.assignment_status = 'active') >= s.required_drivers
        THEN 'allocated' ELSE 'open' END
      WHERE s.shift_id = $1 AND s.shift_status IN ('open', 'allocated')`,
    [shiftId]);
}
