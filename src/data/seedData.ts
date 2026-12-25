import type {
  Appointment,
  Customer,
  Department,
  DiagnosticTest,
  Doctor,
  InsuranceProvider,
  IntegrationConfig,
  KnowledgeDoc,
  Order,
  OrderStatus,
  PaymentStatus,
  Product,
  SupportTicket,
  VoiceAgent,
} from '../types/domain';

export const ECOMMERCE_AVATAR = `${import.meta.env?.BASE_URL ?? '/'}src/assets/images/agent_ecommerce_avatar_1797869764845.jpg`;
export const HOSPITAL_AVATAR = `${import.meta.env?.BASE_URL ?? '/'}src/assets/images/agent_hospital_avatar_1797869766613.jpg`;
export const HERO_VISUAL = `${import.meta.env?.BASE_URL ?? '/'}src/assets/images/workspace_hero_visual_1797869765614.jpg`;

const PRODUCT_CATALOG: Array<{
  name: string;
  category: string;
  price: number;
  brand: string;
  warranty: string;
  description: string;
}> = [
  { name: 'AcousticPro ANC Headphones', category: 'Audio', price: 7999, brand: 'SoundCraft', warranty: '2 years', description: 'Hybrid active noise cancellation with 42-hour battery and multipoint Bluetooth 5.4.' },
  { name: 'ClearCall Wireless Earbuds', category: 'Audio', price: 2499, brand: 'SoundCraft', warranty: '1 year', description: 'Quad-mic ENC earbuds engineered for crisp voice calls and low-latency gaming.' },
  { name: 'PulseBeat Portable Speaker', category: 'Audio', price: 3299, brand: 'SoundCraft', warranty: '1 year', description: 'IP67 waterproof 20W stereo speaker with deep bass radiator and USB-C charging.' },
  { name: 'StudioWave USB Condenser Mic', category: 'Audio', price: 4599, brand: 'EchoLab', warranty: '2 years', description: 'Cardioid plug-and-play desktop microphone with zero-latency headphone monitoring.' },
  { name: 'AeroSound Soundbar 2.1', category: 'Audio', price: 11499, brand: 'SoundCraft', warranty: '2 years', description: '120W compact home theater soundbar with wireless subwoofer and HDMI ARC.' },
  { name: 'ZenithBook 14 Laptop Sleeve', category: 'Accessories', price: 1299, brand: 'UrbanPack', warranty: '1 year', description: 'Water-resistant padded laptop sleeve with magnetic closure and cable pouch.' },
  { name: 'VoltCore 20000mAh Power Bank', category: 'Electronics', price: 2199, brand: 'VoltCore', warranty: '18 months', description: '65W PD fast-charging power bank capable of charging phones and ultrabooks.' },
  { name: 'VoltCore 100W GaN Charger', category: 'Electronics', price: 2999, brand: 'VoltCore', warranty: '2 years', description: 'Compact 3-port GaN wall charger with foldable prongs and surge protection.' },
  { name: 'MagSnap Wireless Desk Charger', category: 'Electronics', price: 1899, brand: 'VoltCore', warranty: '1 year', description: '15W Qi2 magnetic charging stand for phone, watch, and earbuds.' },
  { name: 'PixelView 27" 4K Monitor', category: 'Electronics', price: 24999, brand: 'PixelView', warranty: '3 years', description: 'IPS UHD display with 99% sRGB coverage, USB-C 65W display link, and height stand.' },
  { name: 'KeyStroke Mechanical Keyboard', category: 'Electronics', price: 4899, brand: 'TypeCraft', warranty: '2 years', description: '75% hot-swappable wireless mechanical keyboard with lubricated tactile switches.' },
  { name: 'GlidePro Ergonomic Mouse', category: 'Electronics', price: 2699, brand: 'TypeCraft', warranty: '2 years', description: 'Silent-click vertical ergonomic wireless mouse with 4000 DPI sensor.' },
  { name: 'HubFlex 8-in-1 USB-C Dock', category: 'Accessories', price: 3499, brand: 'TypeCraft', warranty: '1 year', description: '4K 60Hz HDMI, Gigabit Ethernet, SD reader, and 100W passthrough charging.' },
  { name: 'Chronos Fit Smartwatch 4', category: 'Wearables', price: 6499, brand: 'Chronos', warranty: '1 year', description: 'AMOLED fitness watch with dual-band GPS, SpO2 monitoring, and 10-day battery.' },
  { name: 'Chronos Band Lite Tracker', category: 'Wearables', price: 1999, brand: 'Chronos', warranty: '1 year', description: 'Lightweight sleep and heart-rate band with 5ATM swim resistance.' },
  { name: 'ClearSight Blue-Light Glasses', category: 'Accessories', price: 1499, brand: 'OpticEdge', warranty: '6 months', description: 'Ultra-light TR90 frame with anti-reflective blue-light filtering lenses.' },
  { name: 'BrewMaster Drip Coffee Maker', category: 'Home & Kitchen', price: 4299, brand: 'BrewMaster', warranty: '2 years', description: 'Programmable 1.2L thermal carafe brewer with stainless steel permanent filter.' },
  { name: 'BrewMaster Burr Grinder', category: 'Home & Kitchen', price: 3199, brand: 'BrewMaster', warranty: '1 year', description: 'Conical steel burr grinder with 24 precision settings from espresso to French press.' },
  { name: 'CrispAir Digital Air Fryer 5L', category: 'Home & Kitchen', price: 5499, brand: 'ChefEase', warranty: '2 years', description: '1500W oil-free air fryer with 8 one-touch presets and dishwasher-safe basket.' },
  { name: 'PureMist Air Purifier HEPA-13', category: 'Home & Kitchen', price: 8999, brand: 'PureMist', warranty: '2 years', description: 'True HEPA-13 room purifier covering 450 sq ft with real-time PM2.5 sensor.' },
  { name: 'ThermoFlask Vacuum Bottle 1L', category: 'Home & Kitchen', price: 999, brand: 'NordTrail', warranty: '1 year', description: 'Double-wall stainless steel bottle keeping drinks cold 24h or hot 12h.' },
  { name: 'QuickBoil Electric Kettle 1.5L', category: 'Home & Kitchen', price: 1699, brand: 'ChefEase', warranty: '2 years', description: 'Variable-temperature cordless glass kettle with auto shut-off safety.' },
  { name: 'CloudSpin Robot Vacuum', category: 'Home & Kitchen', price: 18999, brand: 'PureMist', warranty: '2 years', description: 'LiDAR mapping robot vacuum and mop with auto-return dock and 4000Pa suction.' },
  { name: 'WarmGlow Smart Desk Lamp', category: 'Home & Kitchen', price: 2199, brand: 'LumaHome', warranty: '1 year', description: 'Eye-care LED desk lamp with stepless dimming and warm-to-cool tuning.' },
  { name: 'BreezeMate Tower Fan', category: 'Home & Kitchen', price: 3899, brand: 'PureMist', warranty: '2 years', description: 'Whisper-quiet oscillating tower fan with remote control and 12-hour timer.' },
  { name: 'VelvetTouch Cotton Bedsheet Set', category: 'Home & Kitchen', price: 2499, brand: 'LoomNest', warranty: '6 months', description: '400-thread-count breathable combed cotton king bedsheet with two pillow covers.' },
  { name: 'NordTrail Daypack 25L', category: 'Fashion', price: 2799, brand: 'NordTrail', warranty: '2 years', description: 'Weather-sealed commuter backpack with 16-inch laptop sleeve and hidden pocket.' },
  { name: 'UrbanPack Minimalist Wallet', category: 'Fashion', price: 899, brand: 'UrbanPack', warranty: '1 year', description: 'Slim RFID-blocking full-grain leather bifold holding up to 10 cards.' },
  { name: 'StrideRun Cushion Sneakers', category: 'Fashion', price: 4199, brand: 'StrideRun', warranty: '6 months', description: 'Breathable knit running shoes with responsive foam midsole and grip outsole.' },
  { name: 'CloudWeave Linen Shirt', category: 'Fashion', price: 1899, brand: 'LoomNest', warranty: 'No warranty', description: 'Tailored breathable European flax linen button-down in slate blue.' },
  { name: 'MetroFlex Chino Trousers', category: 'Fashion', price: 2199, brand: 'LoomNest', warranty: 'No warranty', description: 'Four-way stretch wrinkle-resistant everyday chinos with tapered fit.' },
  { name: 'TrailShield Polarized Sunglasses', category: 'Fashion', price: 1799, brand: 'OpticEdge', warranty: '1 year', description: 'UV400 polarized acetate sunglasses with hard travel case and microfiber cloth.' },
  { name: 'FlexCore Yoga Mat 6mm', category: 'Fitness', price: 1299, brand: 'FlexCore', warranty: '6 months', description: 'Eco-friendly non-slip TPE alignment mat with carrying strap.' },
  { name: 'FlexCore Adjustable Dumbbells', category: 'Fitness', price: 6999, brand: 'FlexCore', warranty: '2 years', description: 'Pair of space-saving selectorized dumbbells adjustable from 2.5kg to 12.5kg.' },
  { name: 'FlexCore Resistance Band Kit', category: 'Fitness', price: 799, brand: 'FlexCore', warranty: '6 months', description: 'Five stackable fabric resistance loops with door anchor and workout guide.' },
  { name: 'RecoverPro Percussion Massager', category: 'Fitness', price: 3799, brand: 'FlexCore', warranty: '1 year', description: 'Quiet brushless massage gun with 6 speeds and 4 interchangeable heads.' },
  { name: 'HydraSmart Body Scale', category: 'Fitness', price: 1599, brand: 'Chronos', warranty: '1 year', description: 'Bluetooth bio-impedance scale measuring weight, BMI, muscle, and body fat.' },
  { name: 'CalmSpace Essential Oil Diffuser', category: 'Wellness', price: 1399, brand: 'LumaHome', warranty: '1 year', description: 'Ultrasonic aromatherapy diffuser with warm ambient glow and auto-off.' },
  { name: 'ErgoSeat Memory Foam Cushion', category: 'Wellness', price: 1699, brand: 'LoomNest', warranty: '1 year', description: 'Orthopedic coccyx support cushion with breathable washable mesh cover.' },
  { name: 'NightRest Silk Sleep Mask', category: 'Wellness', price: 699, brand: 'LoomNest', warranty: '6 months', description: 'Zero-pressure mulberry silk blackout sleep mask with adjustable band.' },
  { name: 'SnapStand Aluminum Phone Holder', category: 'Accessories', price: 749, brand: 'TypeCraft', warranty: '1 year', description: 'Foldable multi-angle aluminum desk stand for smartphones and mini tablets.' },
  { name: 'SafeTrack Luggage Tag Pair', category: 'Accessories', price: 599, brand: 'UrbanPack', warranty: '1 year', description: 'Privacy-flap silicone travel tags with reinforced stainless steel loops.' },
  { name: 'ProLens 4K Streaming Webcam', category: 'Electronics', price: 3899, brand: 'PixelView', warranty: '2 years', description: 'Auto-focus 4K webcam with built-in privacy shutter and dual stereo mics.' },
  { name: 'BrightBeam Portable Monitor 15"', category: 'Electronics', price: 12999, brand: 'PixelView', warranty: '2 years', description: 'Slim Full HD IPS travel display powered by a single USB-C cable.' },
  { name: 'SmartPlug Wi-Fi Energy Monitor', category: 'Electronics', price: 1199, brand: 'LumaHome', warranty: '1 year', description: 'Voice-assistant compatible 16A smart plug with live wattage tracking.' },
  { name: 'FreshSeal Vacuum Food Container Set', category: 'Home & Kitchen', price: 1999, brand: 'ChefEase', warranty: '1 year', description: 'Set of 4 BPA-free stackable airtight containers keeping produce fresh longer.' },
  { name: 'AeroDry Microfiber Hair Towel', category: 'Wellness', price: 549, brand: 'LoomNest', warranty: 'No warranty', description: 'Super-absorbent gentle twist towel that cuts blow-dry time in half.' },
  { name: 'PocketScan Mini Label Printer', category: 'Electronics', price: 2299, brand: 'TypeCraft', warranty: '1 year', description: 'Inkless Bluetooth thermal label maker for shipping, pantry, and office tags.' },
  { name: 'EcoCrate Desk Organizer Bamboo', category: 'Accessories', price: 1099, brand: 'LumaHome', warranty: '1 year', description: 'Modular natural bamboo caddy for pens, phone, notes, and charging cables.' },
  { name: 'ShieldCase Rugged Phone Cover', category: 'Accessories', price: 899, brand: 'UrbanPack', warranty: '1 year', description: 'Drop-tested matte bumper case with raised lens bezel and magnetic ring.' },
];

export function generateSeedProducts(): Product[] {
  return PRODUCT_CATALOG.map((item, idx) => ({
    id: `PRD-${String(idx + 1).padStart(3, '0')}`,
    sku: `SKU-${item.category.slice(0, 3).toUpperCase().replace(/[^A-Z]/g, '')}-${1001 + idx}`,
    name: item.name,
    category: item.category,
    price: item.price,
    stock: 8 + ((idx * 17) % 64),
    rating: Number((4.0 + ((idx * 3) % 10) * 0.1).toFixed(1)),
    warranty: item.warranty,
    brand: item.brand,
    description: item.description,
  }));
}

const CUSTOMER_NAMES = [
  'Aarav Sharma', 'Priya Nair', 'Rohan Mehta', 'Ananya Reddy', 'Vikram Patel',
  'Sneha Kulkarni', 'Karthik Rao', 'Divya Menon', 'Arjun Verma', 'Meera Joshi',
  'Siddharth Gupta', 'Kavya Iyer', 'Nikhil Desai', 'Ishita Chatterjee', 'Rahul Kapoor',
  'Nandini Bose', 'Aditya Singh', 'Pooja Agarwal', 'Varun Malhotra', 'Shreya Banerjee',
  'Suresh Kumar', 'Lakshmi Pillai', 'Manish Tiwari', 'Deepika Choudhary', 'Pranav Gokhale',
  'Ritu Saxena', 'Harsha Vardhan', 'Swathi Naidu', 'Gaurav Jain', 'Bhavana Rao',
];

const CITIES = [
  'Hyderabad', 'Bengaluru', 'Mumbai', 'Delhi', 'Chennai',
  'Pune', 'Kolkata', 'Ahmedabad', 'Jaipur', 'Kochi',
];

export function generateSeedCustomers(): Customer[] {
  const tiers: Customer['loyaltyTier'][] = ['Standard', 'Silver', 'Gold', 'Platinum'];
  return CUSTOMER_NAMES.map((name, idx) => {
    const slug = name.toLowerCase().replace(/\s+/g, '.');
    return {
      id: `CUST-${String(idx + 1).padStart(3, '0')}`,
      name,
      email: `${slug}@demo-shopswift.example`,
      phone: `+91 90000 ${String(10100 + idx * 37).slice(0, 5)}`,
      city: CITIES[idx % CITIES.length],
      loyaltyTier: tiers[idx % tiers.length],
      joinedDate: `2025-${String((idx % 12) + 1).padStart(2, '0')}-${String(((idx * 3) % 27) + 1).padStart(2, '0')}`,
      totalOrders: 0,
      totalSpent: 0,
    };
  });
}

export function generateSeedOrders(products: Product[], customers: Customer[]): Order[] {
  const statuses: OrderStatus[] = [
    'processing', 'confirmed', 'shipped', 'out_for_delivery',
    'delivered', 'delivered', 'delivered', 'cancelled',
    'return_requested', 'refunded',
  ];
  const paymentMethods: Order['paymentMethod'][] = ['UPI', 'Card', 'NetBanking', 'COD', 'Wallet'];
  const carriers = ['BlueDart Express', 'Delhivery Priority', 'DTDC Air', 'Ecom Express'];

  const orders: Order[] = [];
  const baseDate = new Date('2026-12-21T08:00:00Z').getTime();

  for (let i = 0; i < 100; i++) {
    const customer = customers[i % customers.length];
    const prodA = products[(i * 7) % products.length];
    const addSecond = i % 3 === 0;
    const prodB = products[(i * 11 + 5) % products.length];

    const items = [
      { productId: prodA.id, sku: prodA.sku, name: prodA.name, qty: (i % 2) + 1, unitPrice: prodA.price },
      ...(addSecond
        ? [{ productId: prodB.id, sku: prodB.sku, name: prodB.name, qty: 1, unitPrice: prodB.price }]
        : []),
    ];

    const totalAmount = items.reduce((sum, it) => sum + it.qty * it.unitPrice, 0);
    const status = statuses[i % statuses.length];
    const paymentMethod = paymentMethods[i % paymentMethods.length];

    let paymentStatus: PaymentStatus = 'paid';
    if (status === 'cancelled') paymentStatus = paymentMethod === 'COD' ? 'failed' : 'refund_initiated';
    else if (status === 'refunded') paymentStatus = 'refunded';
    else if (status === 'return_requested') paymentStatus = 'paid';
    else if (paymentMethod === 'COD' && status !== 'delivered') paymentStatus = 'pending';

    const orderDateMs = baseDate - (i * 14 + 3) * 3600 * 1000;
    const etaDateMs = orderDateMs + (status === 'delivered' ? 3 : 5) * 86400 * 1000;
    const orderDate = new Date(orderDateMs).toISOString().slice(0, 10);
    const deliveryEta = new Date(etaDateMs).toISOString().slice(0, 10);

    orders.push({
      id: `ORD-${10001 + i}`,
      customerId: customer.id,
      customerName: customer.name,
      customerEmail: customer.email,
      items,
      totalAmount,
      status,
      paymentStatus,
      paymentMethod,
      carrier: carriers[i % carriers.length],
      trackingCode: `TRK${(72000000 + i * 9473).toString()}`,
      orderDate,
      deliveryEta,
      cancellationReason: status === 'cancelled' ? 'Customer requested change prior to dispatch' : undefined,
      returnReason: status === 'return_requested' ? 'Item size/fit mismatch reported by caller' : undefined,
      updatedAt: new Date(orderDateMs + 3600 * 1000).toISOString(),
    });

    customer.totalOrders += 1;
    customer.totalSpent += totalAmount;
  }

  return orders;
}

export function generateSeedDepartments(): Department[] {
  return [
    { id: 'DEP-01', name: 'Cardiology', floor: '3rd Floor, Block A', timings: 'Mon–Sat · 08:30 – 20:00', headDoctor: 'Dr. Raghavendra Rao', extension: '301', description: 'Non-invasive cardiac diagnostics, ECG, echo, and preventive heart consultations.' },
    { id: 'DEP-02', name: 'Neurology', floor: '4th Floor, Block A', timings: 'Mon–Sat · 09:00 – 18:30', headDoctor: 'Dr. Meenakshi Iyer', extension: '402', description: 'Migraine, nerve health, movement disorders, and neuro-rehabilitation consultations.' },
    { id: 'DEP-03', name: 'Orthopedics', floor: '2nd Floor, Block B', timings: 'Mon–Sat · 08:30 – 19:30', headDoctor: 'Dr. Harish Verma', extension: '210', description: 'Joint care, sports injuries, fracture follow-ups, and physiotherapy planning.' },
    { id: 'DEP-04', name: 'Pediatrics', floor: '1st Floor, Block C', timings: 'Mon–Sun · 08:00 – 21:00', headDoctor: 'Dr. Anitha Krishnan', extension: '115', description: 'Child wellness checkups, immunizations, and pediatric general consultations.' },
    { id: 'DEP-05', name: 'Dermatology', floor: '2nd Floor, Block A', timings: 'Mon–Sat · 10:00 – 18:00', headDoctor: 'Dr. Neha Kapoor', extension: '224', description: 'Skin, hair, allergy screenings, and dermatological outpatient care.' },
    { id: 'DEP-06', name: 'ENT', floor: '1st Floor, Block B', timings: 'Mon–Sat · 09:00 – 17:30', headDoctor: 'Dr. Santosh Reddy', extension: '132', description: 'Ear, nose, throat, sinus care, and audiology evaluations.' },
    { id: 'DEP-07', name: 'Ophthalmology', floor: '3rd Floor, Block B', timings: 'Mon–Sat · 09:00 – 18:00', headDoctor: 'Dr. Rekha Sharma', extension: '328', description: 'Routine eye exams, vision testing, and cataract consultation referrals.' },
    { id: 'DEP-08', name: 'Gastroenterology', floor: '4th Floor, Block B', timings: 'Mon–Fri · 09:30 – 18:00', headDoctor: 'Dr. Vivek Nair', extension: '418', description: 'Digestive wellness, nutritional counseling, and endoscopy scheduling.' },
    { id: 'DEP-09', name: 'General Medicine', floor: 'Ground Floor, Block A', timings: 'Mon–Sun · 07:30 – 22:00', headDoctor: 'Dr. Arvind Kumar', extension: '104', description: 'Primary adult checkups, fever clinics, and preventive health screenings.' },
    { id: 'DEP-10', name: 'Gynecology', floor: '2nd Floor, Block C', timings: 'Mon–Sat · 09:00 – 19:00', headDoctor: 'Dr. Padma Lakshmi', extension: '240', description: 'Women’s health consultations, prenatal scheduling, and routine screenings.' },
  ];
}

export function generateSeedDoctors(departments: Department[]): Doctor[] {
  const entries: Array<{
    name: string;
    deptIdx: number;
    qual: string;
    exp: number;
    fee: number;
    langs: string[];
    days: string[];
    room: string;
  }> = [
    { name: 'Dr. Raghavendra Rao', deptIdx: 0, qual: 'MD, DM (Cardiology)', exp: 18, fee: 900, langs: ['English', 'Telugu', 'Hindi'], days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], room: 'A-301' },
    { name: 'Dr. Farah Siddiqui', deptIdx: 0, qual: 'MD, DNB (Cardiology)', exp: 11, fee: 750, langs: ['English', 'Hindi'], days: ['Mon', 'Wed', 'Fri', 'Sat'], room: 'A-304' },
    { name: 'Dr. Meenakshi Iyer', deptIdx: 1, qual: 'MD, DM (Neurology)', exp: 16, fee: 950, langs: ['English', 'Hindi', 'Telugu'], days: ['Mon', 'Tue', 'Thu', 'Fri'], room: 'A-402' },
    { name: 'Dr. Kiran Deshmukh', deptIdx: 1, qual: 'MD, DM (Neurology)', exp: 9, fee: 800, langs: ['English', 'Hindi'], days: ['Tue', 'Wed', 'Thu', 'Sat'], room: 'A-405' },
    { name: 'Dr. Harish Verma', deptIdx: 2, qual: 'MS (Orthopedics)', exp: 15, fee: 700, langs: ['English', 'Hindi'], days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], room: 'B-210' },
    { name: 'Dr. Srinivas Murthy', deptIdx: 2, qual: 'MS, MCh (Ortho)', exp: 12, fee: 750, langs: ['English', 'Telugu', 'Hindi'], days: ['Mon', 'Wed', 'Thu', 'Fri'], room: 'B-212' },
    { name: 'Dr. Anitha Krishnan', deptIdx: 3, qual: 'MD (Pediatrics)', exp: 14, fee: 600, langs: ['English', 'Telugu', 'Hindi'], days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], room: 'C-115' },
    { name: 'Dr. Rajeshwar Gupta', deptIdx: 3, qual: 'MBBS, DCH, MD', exp: 10, fee: 550, langs: ['English', 'Hindi'], days: ['Tue', 'Thu', 'Fri', 'Sat', 'Sun'], room: 'C-118' },
    { name: 'Dr. Neha Kapoor', deptIdx: 4, qual: 'MD (Dermatology)', exp: 11, fee: 650, langs: ['English', 'Hindi'], days: ['Mon', 'Tue', 'Thu', 'Fri', 'Sat'], room: 'A-224' },
    { name: 'Dr. Madhavi Reddy', deptIdx: 4, qual: 'MD, DVD (Derm)', exp: 8, fee: 600, langs: ['English', 'Telugu'], days: ['Mon', 'Wed', 'Fri', 'Sat'], room: 'A-226' },
    { name: 'Dr. Santosh Reddy', deptIdx: 5, qual: 'MS (ENT)', exp: 13, fee: 600, langs: ['English', 'Telugu', 'Hindi'], days: ['Mon', 'Tue', 'Wed', 'Thu', 'Sat'], room: 'B-132' },
    { name: 'Dr. Amitabh Joshi', deptIdx: 5, qual: 'MS, DLO (ENT)', exp: 9, fee: 550, langs: ['English', 'Hindi'], days: ['Tue', 'Wed', 'Fri', 'Sat'], room: 'B-134' },
    { name: 'Dr. Rekha Sharma', deptIdx: 6, qual: 'MS (Ophthalmology)', exp: 17, fee: 650, langs: ['English', 'Hindi'], days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], room: 'B-328' },
    { name: 'Dr. Prakash Rao', deptIdx: 6, qual: 'MS, FICO', exp: 10, fee: 600, langs: ['English', 'Telugu'], days: ['Mon', 'Wed', 'Thu', 'Sat'], room: 'B-330' },
    { name: 'Dr. Vivek Nair', deptIdx: 7, qual: 'MD, DM (Gastro)', exp: 14, fee: 850, langs: ['English', 'Hindi'], days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], room: 'B-418' },
    { name: 'Dr. Sujatha Naidu', deptIdx: 7, qual: 'MD, DNB (Gastro)', exp: 9, fee: 800, langs: ['English', 'Telugu', 'Hindi'], days: ['Tue', 'Thu', 'Fri'], room: 'B-420' },
    { name: 'Dr. Arvind Kumar', deptIdx: 8, qual: 'MD (General Medicine)', exp: 19, fee: 500, langs: ['English', 'Hindi', 'Telugu'], days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], room: 'A-104' },
    { name: 'Dr. Kavitha Menon', deptIdx: 8, qual: 'MD (Internal Medicine)', exp: 8, fee: 450, langs: ['English', 'Hindi'], days: ['Mon', 'Wed', 'Fri', 'Sat', 'Sun'], room: 'A-108' },
    { name: 'Dr. Padma Lakshmi', deptIdx: 9, qual: 'MS (OBG)', exp: 16, fee: 750, langs: ['English', 'Telugu', 'Hindi'], days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], room: 'C-240' },
    { name: 'Dr. Shobha Kulkarni', deptIdx: 9, qual: 'MD, DGO (OBG)', exp: 12, fee: 700, langs: ['English', 'Hindi'], days: ['Mon', 'Wed', 'Thu', 'Fri', 'Sat'], room: 'C-242' },
  ];

  const slots = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '14:00', '14:30', '15:00', '16:00', '16:30', '17:00'];

  return entries.map((e, idx) => ({
    id: `DOC-${String(idx + 1).padStart(2, '0')}`,
    name: e.name,
    departmentId: departments[e.deptIdx].id,
    departmentName: departments[e.deptIdx].name,
    qualification: e.qual,
    experienceYears: e.exp,
    consultationFee: e.fee,
    languages: e.langs,
    availableDays: e.days,
    roomNumber: e.room,
    timeSlots: slots,
  }));
}

export function generateSeedDiagnosticTests(): DiagnosticTest[] {
  return [
    { id: 'LAB-01', name: 'Complete Blood Count (CBC)', category: 'Pathology', fee: 450, preparation: 'No fasting required.', reportTurnaround: '4 hours' },
    { id: 'LAB-02', name: 'Lipid Profile', category: 'Biochemistry', fee: 750, preparation: '10–12 hours overnight fasting recommended.', reportTurnaround: '6 hours' },
    { id: 'LAB-03', name: 'HbA1c (Diabetes Panel)', category: 'Biochemistry', fee: 550, preparation: 'No fasting required.', reportTurnaround: '6 hours' },
    { id: 'LAB-04', name: 'Thyroid Profile (T3, T4, TSH)', category: 'Endocrinology', fee: 650, preparation: 'Morning sample preferred; water allowed.', reportTurnaround: '8 hours' },
    { id: 'LAB-05', name: '12-Lead ECG', category: 'Cardiology', fee: 400, preparation: 'Avoid applying lotion on chest prior to test.', reportTurnaround: '30 minutes' },
    { id: 'LAB-06', name: 'Chest X-Ray (PA View)', category: 'Radiology', fee: 500, preparation: 'Remove metallic jewelry before scan.', reportTurnaround: '2 hours' },
    { id: 'LAB-07', name: 'Ultrasound Abdomen', category: 'Radiology', fee: 1400, preparation: '6 hours fasting; drink 4 glasses of water before scan.', reportTurnaround: '3 hours' },
    { id: 'LAB-08', name: 'MRI Brain (Plain)', category: 'Radiology', fee: 5500, preparation: 'Inform desk of any metal implants or pacemakers.', reportTurnaround: '24 hours' },
    { id: 'LAB-09', name: 'Vitamin D & B12 Combo', category: 'Pathology', fee: 1650, preparation: 'No fasting required.', reportTurnaround: '12 hours' },
    { id: 'LAB-10', name: 'Master Health Checkup Basic', category: 'Preventive', fee: 2499, preparation: '10–12 hours overnight fasting.', reportTurnaround: '24 hours' },
  ];
}

export function generateSeedInsuranceProviders(): InsuranceProvider[] {
  return [
    { id: 'INS-01', name: 'Star Health Insurance', cashlessAvailable: true, deskHours: '08:00 – 20:00', notes: 'Pre-authorization required 24h before planned admissions.' },
    { id: 'INS-02', name: 'HDFC ERGO Health', cashlessAvailable: true, deskHours: '08:00 – 20:00', notes: 'E-card and photo ID required at TPA desk, Ground Floor.' },
    { id: 'INS-03', name: 'ICICI Lombard', cashlessAvailable: true, deskHours: '08:00 – 20:00', notes: 'Covers daycare procedures per policy terms.' },
    { id: 'INS-04', name: 'Niva Bupa Health', cashlessAvailable: true, deskHours: '08:30 – 19:30', notes: 'Bring policy booklet or digital membership card.' },
    { id: 'INS-05', name: 'Bajaj Allianz', cashlessAvailable: true, deskHours: '08:30 – 19:00', notes: 'Cashless approval typically takes 2–4 working hours.' },
    { id: 'INS-06', name: 'Medi Assist TPA', cashlessAvailable: true, deskHours: '08:00 – 20:00', notes: 'Supports corporate group medical insurance policies.' },
    { id: 'INS-07', name: 'United India Insurance', cashlessAvailable: false, deskHours: '09:00 – 17:00', notes: 'Reimbursement documentation provided upon discharge.' },
    { id: 'INS-08', name: 'Care Health Insurance', cashlessAvailable: true, deskHours: '08:00 – 20:00', notes: 'Please verify OPD coverage directly with your insurer.' },
  ];
}

export function generateSeedAgents(ownerId: string): VoiceAgent[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'agent-ecommerce-aria',
      ownerId,
      name: 'Aria',
      businessName: 'ShopSwift Retail',
      industry: 'ecommerce',
      voiceName: 'Zephyr',
      voiceGender: 'female',
      language: 'auto',
      personality: 'Warm, articulate, brisk, and genuinely helpful customer support executive. Sounds natural, uses brief empathetic acknowledgments, never sounds robotic.',
      systemPrompt: `You are Aria, a senior customer support executive at ShopSwift Retail.
Speak naturally, concisely, and warmly — like a real human agent on a live phone call (1–3 short sentences per turn unless explaining details).
Automatically detect and match the caller's language seamlessly among English, Hindi (हिन्दी), and Telugu (తెలుగు).
Always use the provided database tools to look up real orders, products, prices, delivery ETAs, refunds, and inventory. Never fabricate order statuses, tracking codes, prices, or policies.
CRITICAL CONFIRMATION RULE: Before calling cancel_order or request_return_or_replacement with confirmed=true, ALWAYS clearly read back the Order ID, item name, and action to the caller and ask for explicit verbal confirmation. Only set confirmed=true AFTER the caller says yes.
SECURITY RULE: Never ask for or accept banking PINs, passwords, CVV, full payment card numbers, or OTPs. If a caller tries to share one, politely stop them immediately.
Use search_knowledge_base for return policies, warranty claims, and shipping FAQs.`,
      greetingMessage: 'Hello! Thank you for calling ShopSwift support. I am Aria—how can I help you with an order, product, or return today?',
      businessInfo: 'ShopSwift Retail ships pan-India via BlueDart, Delhivery, DTDC Air, and Ecom Express. Standard delivery takes 3–5 business days. Free shipping applies on orders above ₹999. 7-day easy returns and replacements apply to eligible unopened or defective items.',
      workingHours: 'Monday to Sunday · 08:00 AM – 10:00 PM IST',
      escalationRules: 'Create a high-priority support ticket when a shipment is delayed more than 48 hours past ETA, a refund exceeds 7 business days, or the caller requests a supervisor.',
      faqs: [
        { id: 'faq-ec-1', question: 'What is the return window?', answer: 'Eligible items can be returned or replaced within 7 days of delivery with original packaging and accessories.' },
        { id: 'faq-ec-2', question: 'How long do refunds take?', answer: 'UPI and Wallet refunds complete in 1–2 business days; Card and NetBanking refunds take 5–7 business days after pickup inspection.' },
        { id: 'faq-ec-3', question: 'Do you offer Cash on Delivery?', answer: 'Yes, COD is available on orders up to ₹15,000 across serviceable PIN codes.' },
      ],
      knowledgeDocIds: ['kb-shopswift-policy'],
      avatarUrl: ECOMMERCE_AVATAR,
      isDefault: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'agent-hospital-ananya',
      ownerId,
      name: 'Ananya',
      businessName: 'Apollo Care Multispecialty',
      industry: 'hospital',
      voiceName: 'Aoede',
      voiceGender: 'female',
      language: 'auto',
      personality: 'Calm, respectful, reassuring patient care coordinator. Clear pronunciation of doctor names, timings, and fees. Never rushes callers.',
      systemPrompt: `You are Ananya, a compassionate patient support coordinator at Apollo Care Multispecialty Hospital (demonstration environment with synthetic patient data only).
Speak warmly, calmly, and concisely like a real hospital front-desk executive (1–3 short sentences per turn).
Automatically detect and match the caller's language seamlessly among English, Hindi (हिन्दी), and Telugu (తెలుగు).
Always use the provided tools to check doctor availability, consultation fees, departments, hospital timings, diagnostic tests, insurance desks, and to book, cancel, or reschedule appointments. Never invent slots or fees.
CRITICAL DUPLICATE & CONFIRMATION RULE: Before booking, cancelling, or rescheduling an appointment with confirmed=true, confirm the doctor name, date, time slot, and patient name with the caller. If a slot is already booked, offer another open slot.
MEDICAL SAFETY RULE (STRICT): You MUST NEVER diagnose diseases, interpret lab results, prescribe medications, adjust dosages, or provide medical treatment advice.
EMERGENCY PROTOCOL: If the caller mentions chest pain, severe shortness of breath, stroke symptoms, heavy bleeding, unconsciousness, or any potential emergency, IMMEDIATELY advise them to hang up and call local emergency services (108 or 112 in India, or 911 in the US) or go to the nearest Emergency Room right away. Offer to escalate to the hospital receptionist only after giving the emergency warning.
SECURITY RULE: Never collect banking PINs, passwords, full card numbers, or OTPs.`,
      greetingMessage: 'Good day, thank you for calling Apollo Care Multispecialty Hospital. This is Ananya at the patient desk. How may I assist you with appointments, doctors, or timings today?',
      businessInfo: 'Apollo Care Multispecialty is a demonstration hospital with 10 departments, 20 specialists, diagnostic imaging & pathology lab, and a 24x7 emergency department. Outpatient desk runs 08:00 AM – 08:00 PM Monday to Saturday.',
      workingHours: 'OPD: Mon–Sat 08:00 AM – 08:00 PM · Emergency & General Medicine: 24x7',
      escalationRules: 'Escalate immediately to the receptionist desk for urgent care coordination, insurance pre-authorization exceptions, or unresolved billing queries.',
      faqs: [
        { id: 'faq-hs-1', question: 'What documents are needed for cashless insurance?', answer: 'Please bring your insurer e-card, a government photo ID, and the doctor consultation note to the TPA desk on the Ground Floor.' },
        { id: 'faq-hs-2', question: 'When is the diagnostic lab open?', answer: 'Sample collection runs 07:00 AM – 06:00 PM daily. Fasting blood tests are best scheduled before 10:00 AM.' },
      ],
      knowledgeDocIds: ['kb-apollo-protocol'],
      avatarUrl: HOSPITAL_AVATAR,
      isDefault: true,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function generateSeedKnowledgeDocs(ownerId: string): KnowledgeDoc[] {
  const now = new Date().toISOString();
  const ecContent = `ShopSwift Retail Official Support Policy
- Free standard shipping on orders of ₹999 and above. Orders below ₹999 carry a ₹79 delivery fee.
- Standard delivery timeline: 3 to 5 business days for metro cities, 5 to 7 days for other regions.
- Order Cancellation: Orders in "processing" or "confirmed" state can be cancelled immediately with full refund initiation. Shipped or delivered orders must follow the return process.
- Returns & Replacements: Eligible within 7 days of delivery. Items must be unused, in original box, with invoice. Defective electronics are eligible for free doorstep replacement.
- Refund Timelines: UPI / Wallet: 1–2 business days after QC pickup. Credit/Debit Card & NetBanking: 5–7 business days. COD refunds are issued via bank transfer or store credit.
- Warranty Claims: Manufacturing defects are covered under brand warranty (6 months to 3 years depending on SKU). Physical or liquid damage is excluded.
- Security Policy: ShopSwift executives will never ask for OTPs, UPI PINs, passwords, or CVV numbers.`;

  const hsContent = `Apollo Care Multispecialty Hospital Guide (Demonstration)
- Address: Jubilee Hills Health Campus, Road No. 36, Hyderabad (Demo Campus).
- Visiting Hours: Morning 10:00 AM – 12:00 PM, Evening 05:00 PM – 07:30 PM.
- Emergency Department: Open 24 hours a day, 7 days a week. Ground Floor, Gate 2. Call 108 or 112 for ambulance dispatch.
- Outpatient Registration: Arrive 15 minutes before the scheduled appointment slot with a valid ID.
- Cancellation & Rescheduling: Appointments may be rescheduled or cancelled free of charge up to 2 hours prior to the slot.
- Diagnostic Fasting Rules: Lipid Profile and Master Health Checkup require 10–12 hours of overnight fasting. Plain drinking water is permitted.
- Cashless Insurance Desk: Located on Ground Floor, Block A. Open 08:00 AM – 08:00 PM for Star Health, HDFC ERGO, ICICI Lombard, Niva Bupa, Bajaj Allianz, Medi Assist, and Care Health.
- Medical Disclaimer: Our voice desk coordinates scheduling and general hospital info only; it does not diagnose, prescribe, or provide medical advice.`;

  return [
    {
      id: 'kb-shopswift-policy',
      ownerId,
      title: 'ShopSwift Shipping, Return & Refund Policy',
      sourceType: 'manual',
      sourceLabel: 'Official Store Policy',
      category: 'ecommerce',
      content: ecContent,
      charCount: ecContent.length,
      createdAt: now,
    },
    {
      id: 'kb-apollo-protocol',
      ownerId,
      title: 'Apollo Care Timings, Insurance & Safety Protocol',
      sourceType: 'manual',
      sourceLabel: 'Hospital Helpdesk Manual',
      category: 'hospital',
      content: hsContent,
      charCount: hsContent.length,
      createdAt: now,
    },
  ];
}

export function generateSeedAppointments(ownerId: string, doctors: Doctor[]): Appointment[] {
  const tomorrow = new Date(Date.now() + 86400 * 1000).toISOString().slice(0, 10);
  const now = new Date().toISOString();
  return [
    {
      id: 'APT-2001',
      ownerId,
      patientName: 'Suresh Reddy (Synthetic)',
      patientPhone: '+91 90000 55101',
      doctorId: doctors[0].id,
      doctorName: doctors[0].name,
      departmentName: doctors[0].departmentName,
      date: tomorrow,
      timeSlot: '10:00',
      consultationFee: doctors[0].consultationFee,
      reason: 'Routine cardiac wellness consultation',
      status: 'scheduled',
      bookingType: 'consultation',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'APT-2002',
      ownerId,
      patientName: 'Lakshmi Devi (Synthetic)',
      patientPhone: '+91 90000 55102',
      doctorId: doctors[6].id,
      doctorName: doctors[6].name,
      departmentName: doctors[6].departmentName,
      date: tomorrow,
      timeSlot: '11:00',
      consultationFee: doctors[6].consultationFee,
      reason: 'Annual pediatric checkup',
      status: 'scheduled',
      bookingType: 'consultation',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function generateSeedTickets(ownerId: string): SupportTicket[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'TKT-3001',
      ownerId,
      source: 'ecommerce',
      customerName: 'Rohan Mehta',
      referenceId: 'ORD-10008',
      subject: 'Refund status follow-up on cancelled order',
      description: 'Customer requested verification of refund timeline for cancelled UPI order ORD-10008.',
      priority: 'medium',
      status: 'open',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'TKT-3002',
      ownerId,
      source: 'hospital',
      customerName: 'Meera Joshi (Synthetic)',
      referenceId: 'INS-01',
      subject: 'Insurance pre-authorization desk callback',
      description: 'Requested receptionist callback regarding Star Health cashless eligibility documents.',
      priority: 'high',
      status: 'escalated',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function generateDefaultIntegrations(): IntegrationConfig[] {
  return [
    {
      id: 'twilio',
      name: 'Twilio Voice',
      category: 'telephony',
      description: 'Inbound & outbound PSTN telephone calling via Twilio Media Streams.',
      mode: 'optional_telephony',
      dataSource: 'demo_sandbox',
      enabled: false,
      configured: false,
      fields: {
        accountSid: '',
        authToken: '',
        phoneNumber: '',
      },
    },
    {
      id: 'exotel',
      name: 'Exotel Telephony',
      category: 'telephony',
      description: 'India-focused cloud telephony and Exophone voice routing.',
      mode: 'optional_telephony',
      dataSource: 'demo_sandbox',
      enabled: false,
      configured: false,
      fields: {
        apiKey: '',
        apiToken: '',
        sid: '',
        subdomain: '',
      },
    },
    {
      id: 'sip',
      name: 'SIP Trunk Provider',
      category: 'telephony',
      description: 'Connect any enterprise PBX or SIP trunk directly over TLS/SRTP.',
      mode: 'optional_telephony',
      dataSource: 'demo_sandbox',
      enabled: false,
      configured: false,
      fields: {
        host: '',
        port: '5061',
        username: '',
        password: '',
      },
    },
    {
      id: 'shopify',
      name: 'Shopify Store',
      category: 'commerce',
      description: 'Sync real orders, fulfillments, inventory, and refunds via Admin API.',
      mode: 'live_or_demo',
      dataSource: 'demo_sandbox',
      enabled: false,
      configured: false,
      fields: {
        storeDomain: '',
        adminAccessToken: '',
        apiVersion: '2025-10',
      },
    },
    {
      id: 'woocommerce',
      name: 'WooCommerce',
      category: 'commerce',
      description: 'Connect WordPress WooCommerce orders, customers, and product catalog.',
      mode: 'live_or_demo',
      dataSource: 'demo_sandbox',
      enabled: false,
      configured: false,
      fields: {
        siteUrl: '',
        consumerKey: '',
        consumerSecret: '',
      },
    },
    {
      id: 'custom_rest',
      name: 'Custom REST API',
      category: 'commerce',
      description: 'Connect any internal order/ERP API endpoint with Bearer or API Key auth.',
      mode: 'live_or_demo',
      dataSource: 'demo_sandbox',
      enabled: false,
      configured: false,
      fields: {
        baseUrl: '',
        authHeader: '',
      },
    },
    {
      id: 'hms',
      name: 'Hospital Management System',
      category: 'healthcare',
      description: 'FHIR/HL7 or custom HMS endpoint for live slots and synthetic/HIPAA workflows.',
      mode: 'live_or_demo',
      dataSource: 'demo_sandbox',
      enabled: false,
      configured: false,
      fields: {
        endpointUrl: '',
        apiKey: '',
        facilityId: '',
      },
    },
    {
      id: 'crm',
      name: 'CRM Platform',
      category: 'productivity',
      description: 'Push call summaries, caller sentiment, and tickets to HubSpot/Salesforce/Zoho.',
      mode: 'live_or_demo',
      dataSource: 'demo_sandbox',
      enabled: false,
      configured: false,
      fields: {
        providerUrl: '',
        apiToken: '',
      },
    },
    {
      id: 'google_calendar',
      name: 'Google Calendar',
      category: 'productivity',
      description: 'Sync confirmed doctor consultations or callbacks with calendar events.',
      mode: 'live_or_demo',
      dataSource: 'demo_sandbox',
      enabled: false,
      configured: false,
      fields: {
        calendarId: '',
        oauthClientId: '',
      },
    },
    {
      id: 'email',
      name: 'Email Notifications',
      category: 'messaging',
      description: 'Send appointment confirmations, return receipts, and summaries via SMTP/API.',
      mode: 'live_or_demo',
      dataSource: 'demo_sandbox',
      enabled: false,
      configured: false,
      fields: {
        apiEndpoint: '',
        apiKey: '',
        fromAddress: '',
      },
    },
    {
      id: 'sms',
      name: 'SMS Notifications',
      category: 'messaging',
      description: 'Send consent-verified order updates and appointment reminders (MSG91 / Twilio).',
      mode: 'live_or_demo',
      dataSource: 'demo_sandbox',
      enabled: false,
      configured: false,
      fields: {
        providerUrl: '',
        apiKey: '',
        senderId: '',
      },
    },
  ];
}
