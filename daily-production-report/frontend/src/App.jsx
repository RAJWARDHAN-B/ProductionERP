import { useState, useEffect } from 'react';
import { supabase } from './supabaseClient';
import { Eye, EyeOff } from 'lucide-react';
import ProductionLayout from './components/ProductionLayout';
import PurchaseLayout from './components/PurchaseLayout';
import AccountsLayout from './components/AccountsLayout';
import AdminPanel from './components/AdminPanel';
import StoreLayout from './components/StoreLayout';
import QualityLayout from './components/QualityLayout';
import HrLayout from './components/HrLayout';
import DispatchLayout from './components/DispatchLayout';
import NpdLayout from './components/NpdLayout';

export default function App() {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isApproved, setIsApproved] = useState(false);
  const [userRole, setUserRole] = useState('production');

  useEffect(() => {
    checkSession();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      if (currentSession) {
        handleSessionChange(currentSession);
      } else {
        setSession(null);
        setIsApproved(false);
        setLoading(false);
      }
    });

    return () => subscription?.unsubscribe();
  }, []);

  const checkSession = async () => {
    const { data: { session: currentSession } } = await supabase.auth.getSession();
    if (currentSession) {
      await handleSessionChange(currentSession);
    } else {
      setLoading(false);
    }
  };

  const handleSessionChange = async (currentSession) => {
    if (currentSession.user.email === 'admin@gabril.com') {
      setIsApproved(true);
      setSession(currentSession);
      setLoading(false);
      return;
    }

    const { data: approval } = await supabase
      .from('user_approvals')
      .select('is_approved, role')
      .eq('email', currentSession.user.email)
      .maybeSingle();

    if (approval && approval.is_approved) {
      setIsApproved(true);
      setUserRole(approval.role || 'production');
      setSession(currentSession);
    } else {
      setIsApproved(false);
      // If not approved, we shouldn't keep the session active
      await supabase.auth.signOut();
    }
    setLoading(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-slate-600 flex flex-col items-center gap-4">
          <div className="w-8 h-8 rounded-full border-4 border-slate-200 border-t-slate-800 animate-spin"></div>
          <p className="font-semibold">Loading system...</p>
        </div>
      </div>
    );
  }

  if (!session || !isApproved) {
    return <Auth setError={console.error} />;
  }

  if (session.user.email === 'admin@gabril.com') {
    return <AdminPanel session={session} />;
  }

  if (userRole === 'purchase') {
    return <PurchaseLayout session={session} />;
  }

  if (userRole === 'accounts') {
    return <AccountsLayout session={session} />;
  }

  if (userRole === 'store') {
    return <StoreLayout session={session} />;
  }

  if (userRole === 'quality') {
    return <QualityLayout session={session} />;
  }

  if (userRole === 'hr') {
    return <HrLayout session={session} />;
  }

  if (userRole === 'material') {
    return <ProductionLayout session={session} />;
  }

  if (userRole === 'dispatch') {
    return <DispatchLayout session={session} />;
  }

  if (userRole === 'npd') {
    return <NpdLayout session={session} />;
  }

  return <ProductionLayout session={session} />;
}

function Auth({ setError }) {
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleAuth = async (e) => {
    e.preventDefault();
    setLoading(true);
    let error;

    if (isSignUp) {
      // 1. Check if a request already exists
      const { data: existing } = await supabase
        .from('user_approvals')
        .select('*')
        .eq('email', email)
        .single();

      if (existing) {
        alert('An access request for this email ' + (existing.is_approved ? 'has already been approved.' : 'is already pending admin approval.'));
        setLoading(false);
        return;
      }

      // 2. Register in Auth (this might trigger email verification if enabled in Supabase)
      const resp = await supabase.auth.signUp({ email, password });
      error = resp.error;

      if (!error) {
        // 3. Register in approvals table
        const { error: insertError } = await supabase
          .from('user_approvals')
          .insert([{ email, is_approved: false }]);

        if (insertError) {
          console.error("Approval Table Error:", insertError);
        } else {
          await supabase.auth.signOut();
          alert('Access request received! The administrator will review your account soon. You will be able to log in once approved.');
          setIsSignUp(false);
          setEmail('');
          setPassword('');
        }
      }
    } else {
      // Login flow
      const resp = await supabase.auth.signInWithPassword({ email, password });
      error = resp.error;

      if (!error && resp.data.session) {
        // Admin bypasses approval check entirely
        if (email === 'admin@gabril.com') {
          setLoading(false);
          return;
        }

        // Check approval status using maybeSingle() — never throws on "no row found"
        const { data: approval, error: fetchErr } = await supabase
          .from('user_approvals')
          .select('is_approved, role')
          .eq('email', email)
          .maybeSingle();

        if (fetchErr) {
          // Real DB / RLS error — sign out safely and inform user
          console.error('Approval check error:', fetchErr);
          await supabase.auth.signOut();
          alert('Login error: Could not verify your approval status. Please contact the administrator. (' + fetchErr.message + ')');
          setLoading(false);
          return;
        }

        // approval === null  → no record at all (never signed up via the form)
        // approval.is_approved === false → pending
        if (!approval || approval.is_approved === false) {
          await supabase.auth.signOut();
          alert('Wait for Approval: Your account has not been activated by the administrator yet.');
          setLoading(false);
          return;
        }

        // approval.is_approved === true → allowed through ✅
      }
    }

    if (error) alert(error.error_description || error.message);
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-center py-12 sm:px-6 lg:px-8 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] bg-blend-multiply">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center flex-col items-center text-center">
          <img
            src="/GABRIL-LOGO-removebg.png"
            alt="Gabril Industries Logo"
            className="h-24 object-contain drop-shadow-sm mb-4"
            onError={(e) => {
              e.target.style.display = 'none';
              document.getElementById('fallback-title').style.display = 'block';
            }}
          />
          <h2 id="fallback-title" className="hidden text-center text-3xl font-extrabold text-slate-900 drop-shadow-sm">
            GABRIL INDUSTRIES
          </h2>
        </div>
        <h3 className="mt-2 text-center text-lg font-semibold tracking-tight text-slate-700">
          Manufacturing Execution System
        </h3>
        <p className="text-center text-sm text-slate-500 mt-1 uppercase tracking-wider font-bold">
          ERP Portal
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-4 shadow-xl sm:rounded-xl border border-slate-200 sm:px-10">
          <form className="space-y-5" onSubmit={handleAuth}>
            <div>
              <label className="block text-sm font-semibold text-slate-700">Operator Email</label>
              <div className="mt-1">
                <input
                  type="email"
                  required
                  className="appearance-none block w-full px-4 py-3 border border-slate-300 rounded-lg bg-slate-50 focus:bg-white shadow-inner focus:outline-none focus:ring-2 focus:ring-slate-800 focus:border-slate-800 sm:text-sm font-medium transition-all"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter authorized email"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700">Secure Password</label>
              <div className="mt-1 relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  className="appearance-none block w-full px-4 py-3 border border-slate-300 rounded-lg bg-slate-50 focus:bg-white shadow-inner focus:outline-none focus:ring-2 focus:ring-slate-800 focus:border-slate-800 sm:text-sm font-medium transition-all"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 transition-colors focus:outline-none"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>
            </div>

            <div className="pt-2">
              <button
                disabled={loading}
                type="submit"
                className="w-full flex justify-center py-3 px-4 border border-transparent rounded-lg shadow-md text-sm font-bold text-white bg-slate-800 hover:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-slate-900 transition-colors uppercase tracking-wide"
              >
                {loading ? 'Authenticating...' : isSignUp ? 'Request Access' : 'System Login'}
              </button>
            </div>

            <div className="text-sm text-center pt-4 border-t border-slate-100">
              <button type="button" className="text-slate-500 hover:text-slate-800 font-medium transition-colors" onClick={() => setIsSignUp(!isSignUp)}>
                {isSignUp ? 'Return to Gateway' : "Authorized Personnel Sign Up"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
