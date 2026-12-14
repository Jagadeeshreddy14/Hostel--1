import React, { useState } from 'react';
import { Building2, Database, Layers, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { Button } from './ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Input, Label } from './ui/input';
import { Phase1BlueprintModal } from './Phase1BlueprintModal';

export const AuthGate: React.FC = () => {
  const { bootstrap, loadingBootstrap, refreshBootstrap, setSession } = useAuth();
  const [showBlueprint, setShowBlueprint] = useState(false);

  // Setup state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [hostelName, setHostelName] = useState('Sri Srinivasa Boys Hostel');
  const [location, setLocation] = useState('Dilsukhnagar, Hyderabad');
  const [capacity, setCapacity] = useState('150');
  const [submitting, setSubmitting] = useState(false);

  // Login state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  if (showBlueprint) {
    return <Phase1BlueprintModal onBack={() => setShowBlueprint(false)} />;
  }

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          email,
          mobile,
          password,
          hostelName,
          location,
          capacity: Number(capacity) || 150,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Setup failed');
        return;
      }
      setSession(data.token, data.user);
      toast.success('Hostel organization and Super Admin initialized.');
    } catch {
      toast.error('Unable to reach backend server.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Invalid credentials');
        return;
      }
      setSession(data.token, data.user);
      toast.success(`Signed in as ${data.user.fullName}`);
    } catch {
      toast.error('Unable to reach backend server.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="border-b border-slate-200 bg-white px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#0B1F3A] text-white">
            <Building2 className="h-4 w-4" />
          </div>
          <span className="text-sm font-semibold text-[#0B1F3A]">
            Sri Srinivasa Boys Hostel · Management System
          </span>
        </div>
        <Button variant="outline" size="sm" onClick={() => setShowBlueprint(true)}>
          <Layers className="h-3.5 w-3.5" />
          Phase 1 Architecture
        </Button>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        {loadingBootstrap ? (
          <Card className="w-full max-w-md p-6">
            <p className="text-sm text-slate-600">Checking backend and MongoDB status...</p>
          </Card>
        ) : !bootstrap?.dbConfigured || !bootstrap?.dbConnected ? (
          <Card className="w-full max-w-xl">
            <CardHeader>
              <div className="flex items-center gap-2 text-[#0B1F3A]">
                <Database className="h-5 w-5 text-[#059669]" />
                <CardTitle>MongoDB Cloud Database Connection Required</CardTitle>
              </div>
              <CardDescription>
                Backend API is active, waiting for <span className="font-mono">MONGODB_URI</span> in environment variables.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-slate-700">
              <p className="leading-relaxed">
                To protect credentials, MongoDB never connects directly from React. Configure your MongoDB Atlas or local MongoDB connection string in the backend environment before initializing hostel records.
              </p>
              <div className="rounded-md border border-slate-200 bg-[#0B1F3A] p-4 font-mono text-xs text-slate-100 overflow-x-auto">
                <div># .env or AI Studio Secrets</div>
                <div className="mt-1 text-emerald-300">
                  MONGODB_URI=&quot;mongodb+srv://&lt;user&gt;:&lt;password&gt;@cluster.mongodb.net/sri_srinivasa_hms&quot;
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Button variant="emerald" onClick={() => void refreshBootstrap()}>
                  Retry MongoDB Connection
                </Button>
                <Button variant="outline" onClick={() => setShowBlueprint(true)}>
                  View Phase 1 Architecture
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : bootstrap.needsInitialSetup ? (
          <Card className="w-full max-w-lg">
            <CardHeader>
              <CardTitle>Initialize Hostel &amp; Super Admin Account</CardTitle>
              <CardDescription>
                First-run setup for {hostelName}. This creates your organization, hostel tenant, 7 RBAC roles, and primary administrator in MongoDB.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSetup} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="setup-name">Admin Full Name</Label>
                    <Input
                      id="setup-name"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Srinivas Rao"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="setup-mobile">Mobile Number</Label>
                    <Input
                      id="setup-mobile"
                      required
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      placeholder="10-digit Indian mobile"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="setup-email">Admin Email</Label>
                    <Input
                      id="setup-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@srisrinivasahostel.in"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="setup-password">Password (min 8 chars)</Label>
                    <Input
                      id="setup-password"
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 border-t border-slate-200 pt-4">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="setup-hostel">Hostel Name</Label>
                    <Input
                      id="setup-hostel"
                      required
                      value={hostelName}
                      onChange={(e) => setHostelName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="setup-cap">Capacity</Label>
                    <Input
                      id="setup-cap"
                      type="number"
                      required
                      min={10}
                      value={capacity}
                      onChange={(e) => setCapacity(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="setup-loc">Location</Label>
                  <Input
                    id="setup-loc"
                    required
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                  />
                </div>

                <Button type="submit" variant="emerald" className="w-full" disabled={submitting}>
                  {submitting ? 'Initializing MongoDB...' : 'Create Admin & Enter Dashboard'}
                </Button>
              </form>
            </CardContent>
          </Card>
        ) : (
          <Card className="w-full max-w-md">
            <CardHeader>
              <div className="flex items-center gap-2 text-[#0B1F3A]">
                <Lock className="h-4 w-4 text-[#059669]" />
                <CardTitle>Sign In to Hostel Management</CardTitle>
              </div>
              <CardDescription>
                Sri Srinivasa Boys Hostel · Dilsukhnagar, Hyderabad
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="login-email">Email Address</Label>
                  <Input
                    id="login-email"
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="login-password">Password</Label>
                  <Input
                    id="login-password"
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                  />
                </div>
                <Button type="submit" variant="emerald" className="w-full" disabled={submitting}>
                  {submitting ? 'Verifying...' : 'Sign In'}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
};
