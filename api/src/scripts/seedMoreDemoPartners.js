const db = require('../config/db');

const EXTRA_PARTNERS = [
  {
    name: 'Kalyan GreenEV Hub',
    partner_type: 'RENTAL',
    phone: '+919000000201',
    latitude: 19.2478,
    longitude: 73.1389,
    address: 'Khadakpada Circle, Kalyan West (Synthetic Demo)',
    city: 'Kalyan-Dombivli',
    service_type: 'RENTAL',
    vehicle_type: 'ELECTRIC_SCOOTER',
    price: 230,
    price_unit: 'DAY',
    deposit: 900,
    duration: 2,
    delivery: true,
    units: 5,
  },
  {
    name: 'Dombivli Rider Mobility',
    partner_type: 'RENTAL',
    phone: '+919000000202',
    latitude: 19.2189,
    longitude: 73.0867,
    address: 'Phadke Road, Dombivli East (Synthetic Demo)',
    city: 'Kalyan-Dombivli',
    service_type: 'RENTAL',
    vehicle_type: 'PETROL_SCOOTER',
    price: 190,
    price_unit: 'DAY',
    deposit: 700,
    duration: 2,
    delivery: true,
    units: 4,
  },
  {
    name: 'Ulhasnagar QuickFix Garage',
    partner_type: 'GARAGE',
    phone: '+919000000203',
    latitude: 19.2215,
    longitude: 73.1645,
    address: 'Camp 3, Ulhasnagar (Synthetic Demo)',
    city: 'Kalyan-Dombivli',
    service_type: 'REPAIR',
    vehicle_type: 'PETROL_SCOOTER',
    price: 380,
    price_unit: 'ESTIMATE',
    deposit: 0,
    duration: 6,
    delivery: true,
    units: 3,
  },
  {
    name: 'Ambernath EV Battery Care',
    partner_type: 'GARAGE',
    phone: '+919000000204',
    latitude: 19.1945,
    longitude: 73.1922,
    address: 'Station Road, Ambernath (Synthetic Demo)',
    city: 'Kalyan-Dombivli',
    service_type: 'REPAIR',
    vehicle_type: 'ELECTRIC_SCOOTER',
    price: 520,
    price_unit: 'ESTIMATE',
    deposit: 0,
    duration: 5,
    delivery: false,
    units: 2,
  },
  {
    name: 'Bhiwandi Two-Wheeler Rentals',
    partner_type: 'RENTAL',
    phone: '+919000000205',
    latitude: 19.2813,
    longitude: 73.0483,
    address: 'Kalyan Naka, Bhiwandi (Synthetic Demo)',
    city: 'Kalyan-Dombivli',
    service_type: 'RENTAL',
    vehicle_type: 'ELECTRIC_SCOOTER',
    price: 260,
    price_unit: 'DAY',
    deposit: 1000,
    duration: 3,
    delivery: true,
    units: 3,
  },
  {
    name: 'Thane West GigEV Fleet',
    partner_type: 'RENTAL',
    phone: '+919000000206',
    latitude: 19.1972,
    longitude: 72.9722,
    address: 'Naupada, Thane West (Synthetic Demo)',
    city: 'Thane',
    service_type: 'RENTAL',
    vehicle_type: 'ELECTRIC_SCOOTER',
    price: 240,
    price_unit: 'DAY',
    deposit: 1000,
    duration: 2,
    delivery: true,
    units: 6,
  },
  {
    name: 'Majiwada Express Garage',
    partner_type: 'GARAGE',
    phone: '+919000000207',
    latitude: 19.2101,
    longitude: 72.9858,
    address: 'Majiwada Junction, Thane (Synthetic Demo)',
    city: 'Thane',
    service_type: 'REPAIR',
    vehicle_type: 'PETROL_SCOOTER',
    price: 420,
    price_unit: 'ESTIMATE',
    deposit: 0,
    duration: 8,
    delivery: true,
    units: 4,
  },
  {
    name: 'Ghodbunder EV Swap & Repair',
    partner_type: 'GARAGE',
    phone: '+919000000208',
    latitude: 19.2591,
    longitude: 72.9675,
    address: 'Kasarvadavali, Ghodbunder Rd, Thane (Synthetic Demo)',
    city: 'Thane',
    service_type: 'REPAIR',
    vehicle_type: 'ELECTRIC_SCOOTER',
    price: 550,
    price_unit: 'ESTIMATE',
    deposit: 0,
    duration: 4,
    delivery: true,
    units: 3,
  },
  {
    name: 'Vashi Rider Bike Rentals',
    partner_type: 'RENTAL',
    phone: '+919000000209',
    latitude: 19.0771,
    longitude: 72.9986,
    address: 'Sector 17, Vashi, Navi Mumbai (Synthetic Demo)',
    city: 'Thane',
    service_type: 'RENTAL',
    vehicle_type: 'PETROL_SCOOTER',
    price: 210,
    price_unit: 'DAY',
    deposit: 800,
    duration: 3,
    delivery: false,
    units: 5,
  },
  {
    name: 'Airoli Tyre & Brake Workshop',
    partner_type: 'GARAGE',
    phone: '+919000000210',
    latitude: 19.1579,
    longitude: 72.9935,
    address: 'Sector 5, Airoli (Synthetic Demo)',
    city: 'Thane',
    service_type: 'REPAIR',
    vehicle_type: 'PETROL_SCOOTER',
    price: 350,
    price_unit: 'ESTIMATE',
    deposit: 0,
    duration: 4,
    delivery: true,
    units: 4,
  },
];

async function main() {
  let added = 0;
  for (const p of EXTRA_PARTNERS) {
    const exists = await db.query(`SELECT id FROM public.mobility_partners WHERE name = $1 LIMIT 1`, [p.name]);
    if (exists.rows[0]) continue;

    const pRes = await db.query(
      `INSERT INTO public.mobility_partners (name, partner_type, phone, latitude, longitude, address, city, verified, active, is_demo)
       VALUES ($1, $2, $3, $4, $5, $6, $7, true, true, true)
       RETURNING id`,
      [p.name, p.partner_type, p.phone, p.latitude, p.longitude, p.address, p.city]
    );
    const partnerId = pRes.rows[0].id;

    const sRes = await db.query(
      `INSERT INTO public.partner_services (partner_id, service_type, vehicle_type, price, price_unit, deposit, estimated_duration_hours, delivery_available, active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true)
       RETURNING id`,
      [partnerId, p.service_type, p.vehicle_type, p.price, p.price_unit, p.deposit, p.duration, p.delivery]
    );
    const serviceId = sRes.rows[0].id;

    await db.query(
      `INSERT INTO public.partner_inventory (partner_id, service_id, available_units, availability_status)
       VALUES ($1, $2, $3, 'AVAILABLE')`,
      [partnerId, serviceId, p.units]
    );
    added += 1;
  }
  console.log(`Seeded ${added} additional synthetic demo partners.`);
  await db.closePool();
}

main().catch((err) => {
  console.error('Failed to seed extra demo partners:', err.message);
  process.exit(1);
});
