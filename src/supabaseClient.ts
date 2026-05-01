import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = "https://nobulgaphzdbqrwbigwz.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_vqhXOBaiiFzS4W_MwU3rKw_yT1ZUDY6";

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
