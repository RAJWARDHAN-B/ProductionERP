import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

const env = fs.readFileSync('.env', 'utf8');
const supabaseUrl = env.match(/VITE_SUPABASE_URL="?(.*?)"?$/m)[1].trim();
const supabaseKey = env.match(/VITE_SUPABASE_ANON_KEY="?(.*?)"?$/m)[1].trim();

const supabase = createClient(supabaseUrl, supabaseKey);

async function check() {
  const { data } = await supabase.from('production_reports').select('date, machine_no, shift').limit(10);
  console.log(data);
}
check();
