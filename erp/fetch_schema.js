import { createClient } from '@supabase/supabase-js';
const supabaseUrl = 'https://xecegywqyyezxwvodaee.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhlY2VneXdxeXllenh3dm9kYWVlIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3NDA4NDI3MCwiZXhwIjoyMDg5NjYwMjcwfQ.44-LyiWTCcGxi-c2hBY3xs9Hv6IvCQvhxZ-zx3WmcAs';
const supabase = createClient(supabaseUrl, supabaseKey);
async function run() {
    const { data: parts } = await supabase.from('parts').select('*').limit(1);
    console.log(JSON.stringify(parts, null, 2));
}
run();
