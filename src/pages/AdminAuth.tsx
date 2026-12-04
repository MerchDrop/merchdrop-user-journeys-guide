import React, { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/ui/password-input';
import { Shield, ArrowLeft, LogOut, AlertTriangle } from 'lucide-react';
import SEOHelmet from '@/components/SEO/SEOHelmet';
import { useAuth } from '@/context/AuthContext';

export default function AdminAuth() {
  const navigate = useNavigate();
  const { user, isAdmin, isSuperAdmin, loading, signIn, signOut } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!loading && user && (isAdmin || isSuperAdmin)) {
      navigate('/admin', { replace: true });
    }
  }, [user, isAdmin, isSuperAdmin, loading, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await signIn({ email: email.trim(), password });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <SEOHelmet
        title="Admin Login - Secure Access"
        description="Secure admin login portal for platform administrators."
      />

      <div className="min-h-screen bg-gradient-to-br from-background via-background to-muted/30 flex items-center justify-center p-4">
        <div className="w-full max-w-md">
          <div className="mb-6">
            <Link to="/">
              <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground">
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back to Main Site
              </Button>
            </Link>
          </div>

          <Card className="shadow-xl border-border/50">
            <CardHeader className="text-center space-y-4">
              <div className="flex items-center justify-center">
                <div className="p-3 rounded-full bg-primary/10 border border-primary/20">
                  <Shield className="w-8 h-8 text-primary" />
                </div>
              </div>
              <div>
                <CardTitle className="text-2xl font-bold">Admin Portal</CardTitle>
                <CardDescription className="text-muted-foreground">
                  Sign in with an administrator account
                </CardDescription>
              </div>
            </CardHeader>

            <CardContent>
              {user && !loading && !isAdmin && !isSuperAdmin ? (
                <div className="space-y-4 text-center">
                  <div className="flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-left text-sm">
                    <AlertTriangle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
                    <div>
                      <p className="font-medium">Access denied</p>
                      <p className="text-muted-foreground">
                        Signed in as <strong>{user.email}</strong>, which does not have administrator privileges.
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => signOut()}
                  >
                    <LogOut className="w-4 h-4 mr-2" />
                    Sign Out & Switch Account
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="admin-email">Email</Label>
                    <Input
                      id="admin-email"
                      type="email"
                      autoComplete="email"
                      placeholder="admin@merchdrop.live"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="admin-password">Password</Label>
                    <PasswordInput
                      id="admin-password"
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                  </div>
                  <Button type="submit" className="w-full h-11" disabled={submitting || loading}>
                    <Shield className="w-4 h-4 mr-2" />
                    {submitting ? 'Signing in…' : 'Sign In to Admin Portal'}
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>

          <div className="mt-4 text-center">
            <p className="text-xs text-muted-foreground">
              All admin activities are monitored and logged for security purposes.
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
