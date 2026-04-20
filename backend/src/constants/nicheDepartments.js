/**
 * Niche-driven department defaults.
 *
 * When a tenant is provisioned (or explicitly reset), we seed the
 * tenant_settings.departments row with the list of departments conventional
 * for that niche. Sources for the mappings:
 *   - BLS SOC major groups (food prep/service, retail, healthcare, personal care)
 *   - Toast / 7shifts / Homebase default role templates (hospitality SaaS)
 *   - Square / Lightspeed POS department presets (retail)
 *   - NAICS 4-digit industry classifications for services/construction
 *
 * The lists are deliberately small (4–6 entries) — enough to cover 80% of
 * small-business staffing, with room for the tenant owner to add custom
 * departments via the settings page.
 *
 * Add new niches: append a NICHES entry (with matching label in the frontend
 * TenantsList NICHES array) and a DEPARTMENTS entry here. No DB migration.
 */

const DEPARTMENTS = {
  restaurant: [
    'Kitchen / Back-of-House',
    'Front-of-House',
    'Bar',
    'Hosting',
    'Bussing & Cleaning',
    'Management',
  ],
  cafe: [
    'Bar / Espresso',
    'Front Counter',
    'Kitchen / Pastry',
    'Cleaning',
    'Management',
  ],
  bakery: [
    'Production / Bake',
    'Decorating',
    'Front Counter',
    'Packaging',
    'Management',
  ],
  bar: [
    'Bartending',
    'Servers',
    'Security',
    'Bar Back',
    'Cleaning',
    'Management',
  ],
  fast_food: [
    'Cooks / Grill',
    'Cashiers / Counter',
    'Drive-Thru',
    'Cleaning',
    'Management',
  ],
  food_truck: [
    'Cooks',
    'Service Window',
    'Prep',
    'Cleaning',
    'Management',
  ],
  catering: [
    'Kitchen',
    'Event Service',
    'Logistics / Delivery',
    'Sales',
    'Management',
  ],
  grocery: [
    'Cashiers',
    'Stocking / Inventory',
    'Produce',
    'Deli / Hot Foods',
    'Cleaning',
    'Management',
  ],
  retail: [
    'Storefront / Sales Floor',
    'Cashiers',
    'Stockroom / Inventory',
    'Visual Merchandising',
    'Receiving',
    'Management',
  ],
  pharmacy: [
    'Pharmacist',
    'Pharmacy Tech',
    'Front Store / Cashier',
    'Inventory',
    'Management',
  ],
  clinic: [
    'Clinical Staff',
    'Front Desk / Reception',
    'Billing / Insurance',
    'Lab',
    'Management',
  ],
  salon: [
    'Stylists / Barbers',
    'Reception',
    'Shampoo / Assistant',
    'Cleaning',
    'Management',
  ],
  spa: [
    'Therapists',
    'Reception',
    'Cleaning',
    'Retail / Products',
    'Management',
  ],
  gym: [
    'Trainers / Coaches',
    'Front Desk',
    'Cleaning / Maintenance',
    'Group Classes',
    'Sales',
    'Management',
  ],
  hotel: [
    'Front Desk',
    'Housekeeping',
    'Maintenance',
    'Food & Beverage',
    'Concierge',
    'Management',
  ],
  professional_services: [
    'Operations',
    'Client Services',
    'Sales / Business Dev',
    'Admin',
    'Management',
  ],
  construction: [
    'Field Crew',
    'Foremen',
    'Estimating / Office',
    'Equipment / Yard',
    'Management',
  ],
  automotive: [
    'Technicians',
    'Service Advisors',
    'Parts',
    'Detailing',
    'Management',
  ],
  cleaning_services: [
    'Field Crew',
    'Dispatch',
    'Quality / Inspection',
    'Office',
    'Management',
  ],
  education: [
    'Instructors',
    'Admin / Reception',
    'Curriculum',
    'Management',
  ],
  nonprofit: [
    'Programs',
    'Development / Fundraising',
    'Admin',
    'Volunteers',
    'Management',
  ],
  // Catch-all: no preset. Owner adds their own departments.
  other: [],
};

function getDepartmentsForNiche(niche) {
  if (!niche || typeof niche !== 'string') return [];
  return DEPARTMENTS[niche] ? [...DEPARTMENTS[niche]] : [];
}

module.exports = { DEPARTMENTS, getDepartmentsForNiche };
