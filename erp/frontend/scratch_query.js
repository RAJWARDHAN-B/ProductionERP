import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

const env = fs.readFileSync('.env', 'utf8');
const supabaseUrl = env.match(/VITE_SUPABASE_URL="?(.*?)"?$/m)[1].trim();
const supabaseKey = env.match(/VITE_SUPABASE_ANON_KEY="?(.*?)"?$/m)[1].trim();
const supabase = createClient(supabaseUrl, supabaseKey);

async function check() {
  const parts = await supabase.from('parts').select('*').limit(3);
  console.log("parts data:", parts.data, "error:", parts.error);
  
  const items = await supabase.from('items').select('id, item_name, unit').limit(5);
  console.log("items sample:", items.data, "error:", items.error);
}
check();
