import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { CheckCircle, ArrowRight, Sparkles, Shield, Palette, ShoppingBag, Clock, AlertCircle } from 'lucide-react';
import { Header } from '@/components/layout/Header';
import { supabase } from '@/integrations/supabase/client';

const EmailConfirmation = () => {
  const [userRole, setUserRole] = useState<'artist' | 'designer' | 'user'>('user');
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [checking, setChecking] = useState(true);
  const [verificationError, setVerificationError] = useState<string | null>(null);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    const role = searchParams.get('role') as 'artist' | 'designer' | 'user' | null;
    if (role && ['artist', 'designer', 'user'].includes(role)) {
      setUserRole(role);
    }

    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const errDesc = searchParams.get('error_description') || hashParams.get('error_description');
    if (errDesc) {
      setVerificationError(errDesc);
      setChecking(false);
      return;
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      if (session) {
        setIsSignedIn(true);
        setChecking(false);
      }
    });

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active) return;
      if (session) {
        setIsSignedIn(true);
        setChecking(false);
        return;
      }
      // Give Supabase PKCE/hash exchange a moment to complete; if still no session and no token params, show prompt.
      setTimeout(async () => {
        if (!active) return;
        const { data: { session: s } } = await supabase.auth.getSession();
        if (!active) return;
        if (s) {
          setIsSignedIn(true);
        } else if (!searchParams.get('code') && !hashParams.get('access_token')) {
          setVerificationError('No active verification session found. Please click the confirmation link from your email or sign in.');
        }
        setChecking(false);
      }, 1500);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [searchParams]);

  if (checking) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <div className="container mx-auto px-4 py-20 flex flex-col items-center gap-3">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary" />
          <p className="text-sm text-muted-foreground">Confirming your email…</p>
        </div>
      </div>
    );
  }

  if (verificationError && !isSignedIn) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <div className="container mx-auto px-4 py-16 max-w-md">
          <Card>
            <CardHeader className="text-center">
              <div className="flex justify-center mb-3">
                <div className="rounded-full bg-destructive/10 p-3">
                  <AlertCircle className="h-8 w-8 text-destructive" />
                </div>
              </div>
              <CardTitle>Email verification incomplete</CardTitle>
              <CardDescription>{verificationError}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button asChild className="w-full">
                <Link to="/user-auth">Sign In</Link>
              </Button>
              <Button asChild variant="outline" className="w-full">
                <Link to="/">Return Home</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />
      
      <div className="container mx-auto px-4 py-12">
        <div className="max-w-2xl mx-auto">
          <div className="space-y-10 animate-fade-in-up">
              {/* Celebratory Success Hero */}
              <div className="text-center space-y-6">
                <div className="flex justify-center relative">
                  {/* Animated background glow */}
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="w-32 h-32 bg-success/20 rounded-full blur-3xl animate-pulse"></div>
                  </div>
                  
                  {/* Success icon with sparkles */}
                  <div className="relative">
                    <div className="bg-gradient-to-br from-success to-success/80 rounded-full p-8 shadow-design-focus">
                      <CheckCircle className="w-20 h-20 text-white" strokeWidth={2.5} />
                    </div>
                    <div className="absolute -top-2 -right-2 animate-bounce delay-100">
                      <Sparkles className="w-8 h-8 text-success fill-success" />
                    </div>
                    <div className="absolute -bottom-1 -left-2 animate-bounce delay-300">
                      <Sparkles className="w-6 h-6 text-success fill-success" />
                    </div>
                  </div>
                </div>

                {/* Heading with gradient */}
                <div className="space-y-4">
                  <h1 className="text-5xl md:text-6xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
                    Email Confirmed!
                  </h1>
                  <p className="text-xl md:text-2xl text-muted-foreground max-w-2xl mx-auto">
                    {getRoleBasedDescription()}
                  </p>
                </div>

                {/* Role Badge */}
                {getRoleBadge()}
              </div>

              {/* Role-Specific Feature Cards */}
              <div className="grid md:grid-cols-3 gap-4">
                {getRoleFeatures().map((feature, index) => (
                  <Card 
                    key={index} 
                    className="border-border bg-card shadow-design-card hover:shadow-design-hover transition-all duration-300 animate-fade-in-up"
                    style={{ animationDelay: `${index * 100}ms` }}
                  >
                    <CardContent className="p-6 space-y-3">
                      <div className="bg-primary/5 rounded-full w-12 h-12 flex items-center justify-center">
                        {feature.icon}
                      </div>
                      <h3 className="font-semibold text-lg">{feature.title}</h3>
                      <p className="text-sm text-muted-foreground">{feature.description}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>

              {/* Next Steps Timeline Card */}
              <Card className="border-success/20 bg-gradient-to-br from-card to-success/5 shadow-design-card">
                <CardContent className="p-8">
                  <div className="flex items-start gap-4 mb-6">
                    <div className="bg-success/10 rounded-full p-3 shrink-0">
                      <ArrowRight className="w-6 h-6 text-success" />
                    </div>
                    <div>
                      <h2 className="font-bold text-2xl mb-2">What Happens Next?</h2>
                      <p className="text-muted-foreground">
                        {getRoleBasedNextSteps()}
                      </p>
                    </div>
                  </div>

                  {/* Timeline Steps */}
                  {userRole !== 'user' && (
                    <div className="ml-14 space-y-4 border-l-2 border-success/20 pl-6">
                      <div className="relative">
                        <div className="absolute -left-[29px] w-4 h-4 rounded-full bg-success border-2 border-white"></div>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <Shield className="w-4 h-4 text-success" />
                            <h4 className="font-semibold">Review Process</h4>
                          </div>
                          <p className="text-sm text-muted-foreground">Our team will review your application within 48 hours</p>
                        </div>
                      </div>
                      <div className="relative">
                        <div className="absolute -left-[29px] w-4 h-4 rounded-full bg-border border-2 border-white"></div>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <CheckCircle className="w-4 h-4 text-muted-foreground" />
                            <h4 className="font-semibold">Approval Notification</h4>
                          </div>
                          <p className="text-sm text-muted-foreground">You'll receive an email once your account is approved</p>
                        </div>
                      </div>
                      <div className="relative">
                        <div className="absolute -left-[29px] w-4 h-4 rounded-full bg-border border-2 border-white"></div>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <Sparkles className="w-4 h-4 text-muted-foreground" />
                            <h4 className="font-semibold">Start Creating</h4>
                          </div>
                          <p className="text-sm text-muted-foreground">Begin {userRole === 'artist' ? 'selling your merchandise' : 'uploading designs'}</p>
                        </div>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Primary Actions */}
              <div className="space-y-4">
                <Button 
                  onClick={handlePrimaryAction} 
                  className="w-full h-14 text-lg group shadow-design-hover"
                  size="lg"
                >
                  {getRoleBasedButtonText()}
                  <ArrowRight className="ml-2 h-5 w-5 group-hover:translate-x-1 transition-transform" />
                </Button>
                {!isSignedIn && (
                  <Button 
                    variant="outline" 
                    onClick={() => navigate('/login')} 
                    className="w-full h-14 text-lg"
                    size="lg"
                  >
                    Sign In to Your Account
                  </Button>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <Button 
                    variant="outline" 
                    onClick={() => navigate('/')} 
                    className="h-12"
                  >
                    Go to Home
                  </Button>
                  <Button 
                    variant="outline" 
                    onClick={() => navigate('/shop')} 
                    className="h-12"
                  >
                    Browse Shop
                  </Button>
                </div>
              </div>

              {/* Help text */}
          </div>
        </div>
      </div>
    </div>
  );

  function getRoleBasedDescription() {
    switch (userRole) {
      case 'artist':
        return 'Welcome to Merchdrop! Your artist journey begins now.';
      case 'designer':
        return 'Welcome to Merchdrop! Start creating amazing designs.';
      default:
        return 'Welcome to Merchdrop! Discover exclusive artist merchandise.';
    }
  }

  function getRoleBadge() {
    const badges = {
      artist: { label: 'Artist Account', icon: <Palette className="w-4 h-4" />, color: 'from-purple-500 to-pink-500' },
      designer: { label: 'Designer Account', icon: <Sparkles className="w-4 h-4" />, color: 'from-blue-500 to-cyan-500' },
      user: null, // No badge for user role
    };

    const badge = badges[userRole];

    if (!badge) return null;

    return (
      <div className={`inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gradient-to-r ${badge.color} text-white font-semibold shadow-lg animate-fade-in-up delay-200`}>
        {badge.icon}
        <span>{badge.label}</span>
      </div>
    );
  }

  function getRoleFeatures() {
    switch (userRole) {
      case 'artist':
        return [
          {
            icon: <Palette className="w-6 h-6 text-primary" />,
            title: 'Your Artist Hub',
            description: 'Manage your products, track sales, and grow your brand'
          },
          {
            icon: <Shield className="w-6 h-6 text-primary" />,
            title: 'Verified Status',
            description: 'Build trust with customers through verified artist badge'
          },
          {
            icon: <Clock className="w-6 h-6 text-primary" />,
            title: '48-Hour Review',
            description: 'Quick approval process to get you started selling'
          }
        ];
      case 'designer':
        return [
          {
            icon: <Sparkles className="w-6 h-6 text-primary" />,
            title: 'Creative Studio',
            description: 'Upload and manage your design portfolio'
          },
          {
            icon: <Palette className="w-6 h-6 text-primary" />,
            title: 'Collaborate',
            description: 'Work with artists to bring designs to life'
          },
          {
            icon: <Clock className="w-6 h-6 text-primary" />,
            title: 'Fast Approval',
            description: 'Get reviewed within 48 hours and start earning'
          }
        ];
      default:
        return [
          {
            icon: <ShoppingBag className="w-6 h-6 text-primary" />,
            title: 'Exclusive Merch',
            description: 'Design exclusive items for verified artists.'
          },
          {
            icon: <Shield className="w-6 h-6 text-primary" />,
            title: 'Secure Shopping',
            description: 'Safe and protected checkout experience'
          },
          {
            icon: <Sparkles className="w-6 h-6 text-primary" />,
            title: 'Support Creatives',
            description: 'Every purchase directly supports a diverse community of creators'
          }
        ];
    }
  }

  function getRoleBasedNextSteps() {
    switch (userRole) {
      case 'artist':
        return 'Complete your artist profile with your bio, branding, and social links. Our team will review your application and notify you via email.';
      case 'designer':
        return 'Complete your designer profile with your portfolio and bio. Our team will review your application and notify you via email.';
      default:
        return 'Unleash your creativity — start designing standout merch, team up with amazing artists, and watch your earnings grow with every sale!';
    }
  }

  function getRoleBasedButtonText() {
    switch (userRole) {
      case 'artist':
        return 'Complete My Artist Profile';
      case 'designer':
        return 'Complete My Designer Profile';
      default:
        return 'Start Designing';
    }
  }

  function handlePrimaryAction() {
    switch (userRole) {
      case 'artist':
        navigate('/dashboard/profile');
        break;
      case 'designer':
        navigate('/designer/profile');
        break;
      default:
        navigate('/');
        break;
    }
  }
};

export default EmailConfirmation;