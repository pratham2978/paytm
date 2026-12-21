const db = require('../config/db');

const PAN_INDIA_PARTNERS = [
  // Dense Mumbai coverage (Rentals + Garages)
  { name: 'Andheri West EV Fleet', partner_type: 'RENTAL', latitude: 19.1364, longitude: 72.8296, address: 'Link Road, Andheri West, Mumbai (Synthetic Demo)', city: 'Mumbai', vehicle_type: 'ELECTRIC_SCOOTER', price: 260, units: 6, delivery: true },
  { name: 'Bandra Rider Rentals', partner_type: 'RENTAL', latitude: 19.0596, longitude: 72.8295, address: 'Hill Road, Bandra West, Mumbai (Synthetic Demo)', city: 'Mumbai', vehicle_type: 'PETROL_SCOOTER', price: 220, units: 4, delivery: true },
  { name: 'Dadar Central Bike Hub', partner_type: 'RENTAL', latitude: 19.0178, longitude: 72.8478, address: 'Dadar TT Circle, Mumbai (Synthetic Demo)', city: 'Mumbai', vehicle_type: 'ELECTRIC_SCOOTER', price: 250, units: 5, delivery: true },
  { name: 'Lower Parel GigEV', partner_type: 'RENTAL', latitude: 18.9977, longitude: 72.8376, address: 'Senapati Bapat Marg, Lower Parel, Mumbai (Synthetic Demo)', city: 'Mumbai', vehicle_type: 'ELECTRIC_SCOOTER', price: 270, units: 4, delivery: true },
  { name: 'Powai Lake EV Scooters', partner_type: 'RENTAL', latitude: 19.1176, longitude: 72.9060, address: 'Hiranandani, Powai, Mumbai (Synthetic Demo)', city: 'Mumbai', vehicle_type: 'ELECTRIC_SCOOTER', price: 255, units: 5, delivery: true },
  { name: 'Borivali Rider Bikes', partner_type: 'RENTAL', latitude: 19.2307, longitude: 72.8567, address: 'SV Road, Borivali West, Mumbai (Synthetic Demo)', city: 'Mumbai', vehicle_type: 'PETROL_SCOOTER', price: 195, units: 6, delivery: true },
  { name: 'Chembur Swift Rentals', partner_type: 'RENTAL', latitude: 19.0522, longitude: 72.9005, address: 'Chembur Naka, Mumbai (Synthetic Demo)', city: 'Mumbai', vehicle_type: 'ELECTRIC_SCOOTER', price: 235, units: 4, delivery: true },
  { name: 'Kurla Junction Garage', partner_type: 'GARAGE', latitude: 19.0726, longitude: 72.8845, address: 'LBS Marg, Kurla West, Mumbai (Synthetic Demo)', city: 'Mumbai', vehicle_type: 'PETROL_SCOOTER', price: 400, units: 4, delivery: true },
  { name: 'Malad EV & Battery Care', partner_type: 'GARAGE', latitude: 19.1874, longitude: 72.8484, address: 'Malad West, Mumbai (Synthetic Demo)', city: 'Mumbai', vehicle_type: 'ELECTRIC_SCOOTER', price: 480, units: 3, delivery: true },
  { name: 'Ghatkopar Auto Clinic', partner_type: 'GARAGE', latitude: 19.0860, longitude: 72.9090, address: 'Ghatkopar East, Mumbai (Synthetic Demo)', city: 'Mumbai', vehicle_type: 'PETROL_SCOOTER', price: 370, units: 5, delivery: true },
  { name: 'Mulund Highway Garage', partner_type: 'GARAGE', latitude: 19.1726, longitude: 72.9565, address: 'Mulund West, Mumbai (Synthetic Demo)', city: 'Mumbai', vehicle_type: 'ELECTRIC_SCOOTER', price: 450, units: 3, delivery: true },
  { name: 'Colaba South Two-Wheeler Care', partner_type: 'GARAGE', latitude: 18.9067, longitude: 72.8147, address: 'Colaba Causeway, Mumbai (Synthetic Demo)', city: 'Mumbai', vehicle_type: 'PETROL_SCOOTER', price: 500, units: 2, delivery: false },
  { name: 'Goregaon FilmCity EV Care', partner_type: 'GARAGE', latitude: 19.1663, longitude: 72.8526, address: 'Goregaon East, Mumbai (Synthetic Demo)', city: 'Mumbai', vehicle_type: 'ELECTRIC_SCOOTER', price: 460, units: 3, delivery: true },
  { name: 'Sion Circle QuickFix', partner_type: 'GARAGE', latitude: 19.0434, longitude: 72.8633, address: 'Sion Circle, Mumbai (Synthetic Demo)', city: 'Mumbai', vehicle_type: 'PETROL_SCOOTER', price: 390, units: 4, delivery: true },
  { name: 'Kandivali Thakur EV Rentals', partner_type: 'RENTAL', latitude: 19.2056, longitude: 72.8691, address: 'Thakur Village, Kandivali East, Mumbai (Synthetic Demo)', city: 'Mumbai', vehicle_type: 'ELECTRIC_SCOOTER', price: 225, units: 5, delivery: true },

  // Pan-India major cities
  { name: 'Pune Hinjewadi EV Rentals', partner_type: 'RENTAL', latitude: 18.5913, longitude: 73.7389, address: 'Hinjewadi Phase 1, Pune (Synthetic Demo)', city: 'Pune', vehicle_type: 'ELECTRIC_SCOOTER', price: 240, units: 6, delivery: true },
  { name: 'Pune Kothrud Bike Garage', partner_type: 'GARAGE', latitude: 18.5074, longitude: 73.8077, address: 'Paud Road, Kothrud, Pune (Synthetic Demo)', city: 'Pune', vehicle_type: 'PETROL_SCOOTER', price: 360, units: 4, delivery: true },
  { name: 'Delhi Connaught Rider EV', partner_type: 'RENTAL', latitude: 28.6315, longitude: 77.2167, address: 'Connaught Place, New Delhi (Synthetic Demo)', city: 'Delhi', vehicle_type: 'ELECTRIC_SCOOTER', price: 230, units: 8, delivery: true },
  { name: 'Delhi Lajpat Nagar Garage', partner_type: 'GARAGE', latitude: 28.5677, longitude: 77.2433, address: 'Lajpat Nagar, New Delhi (Synthetic Demo)', city: 'Delhi', vehicle_type: 'PETROL_SCOOTER', price: 410, units: 5, delivery: true },
  { name: 'Bengaluru Koramangala EV Hub', partner_type: 'RENTAL', latitude: 12.9352, longitude: 77.6245, address: 'Koramangala 4th Block, Bengaluru (Synthetic Demo)', city: 'Bengaluru', vehicle_type: 'ELECTRIC_SCOOTER', price: 250, units: 7, delivery: true },
  { name: 'Bengaluru Indiranagar EV Care', partner_type: 'GARAGE', latitude: 12.9784, longitude: 77.6408, address: '100 Feet Road, Indiranagar, Bengaluru (Synthetic Demo)', city: 'Bengaluru', vehicle_type: 'ELECTRIC_SCOOTER', price: 490, units: 4, delivery: true },
  { name: 'Hyderabad Madhapur Rentals', partner_type: 'RENTAL', latitude: 17.4483, longitude: 78.3915, address: 'Madhapur, Hyderabad (Synthetic Demo)', city: 'Hyderabad', vehicle_type: 'ELECTRIC_SCOOTER', price: 220, units: 5, delivery: true },
  { name: 'Chennai T-Nagar Bike Care', partner_type: 'GARAGE', latitude: 13.0418, longitude: 80.2341, address: 'T. Nagar, Chennai (Synthetic Demo)', city: 'Chennai', vehicle_type: 'PETROL_SCOOTER', price: 380, units: 4, delivery: true },
  { name: 'Kolkata Salt Lake EV Rentals', partner_type: 'RENTAL', latitude: 22.5867, longitude: 88.4171, address: 'Sector V, Salt Lake, Kolkata (Synthetic Demo)', city: 'Kolkata', vehicle_type: 'ELECTRIC_SCOOTER', price: 210, units: 5, delivery: true },
  { name: 'Ahmedabad Navrangpura Garage', partner_type: 'GARAGE', latitude: 23.0375, longitude: 72.5612, address: 'Navrangpura, Ahmedabad (Synthetic Demo)', city: 'Ahmedabad', vehicle_type: 'PETROL_SCOOTER', price: 340, units: 4, delivery: true },
  { name: 'Jaipur MI Road Rider Rentals', partner_type: 'RENTAL', latitude: 26.9157, longitude: 75.8056, address: 'MI Road, Jaipur (Synthetic Demo)', city: 'Jaipur', vehicle_type: 'PETROL_SCOOTER', price: 190, units: 4, delivery: false },
];

async function main() {
  let added = 0;
  for (const p of PAN_INDIA_PARTNERS) {
    const exists = await db.query(`SELECT id FROM public.mobility_partners WHERE name = $1 LIMIT 1`, [p.name]);
    if (exists.rows[0]) continue;

    const pRes = await db.query(
      `INSERT INTO public.mobility_partners (name, partner_type, phone, latitude, longitude, address, city, verified, active, is_demo)
       VALUES ($1, $2, '+919000000999', $3, $4, $5, $6, true, true, true)
       RETURNING id`,
      [p.name, p.partner_type, p.latitude, p.longitude, p.address, p.city]
    );
    const partnerId = pRes.rows[0].id;
    const isRental = p.partner_type === 'RENTAL';

    const sRes = await db.query(
      `INSERT INTO public.partner_services (partner_id, service_type, vehicle_type, price, price_unit, deposit, estimated_duration_hours, delivery_available, active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true)
       RETURNING id`,
      [partnerId, isRental ? 'RENTAL' : 'REPAIR', p.vehicle_type, p.price, isRental ? 'DAY' : 'ESTIMATE', isRental ? 800 : 0, isRental ? 2 : 6, p.delivery]
    );

    await db.query(
      `INSERT INTO public.partner_inventory (partner_id, service_id, available_units, availability_status)
       VALUES ($1, $2, $3, 'AVAILABLE')`,
      [partnerId, sRes.rows[0].id, p.units]
    );
    added += 1;
  }
  console.log(`Seeded ${added} Mumbai + Pan-India synthetic demo partners.`);
  await db.closePool();
}

main().catch((err) => {
  console.error('Failed to seed pan-India partners:', err.message);
  process.exit(1);
});
