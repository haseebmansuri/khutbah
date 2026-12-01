import { useState } from 'react';
import { View } from 'react-native';

import { Field } from '@/components/field';
import { Text } from '@/components/text';
import { Button, Card } from '@/components/ui';
import { startSignIn, signInWithAdminToken, verifyCode } from '@/lib/account';
import { useTheme } from '@/lib/theme';

/**
 * Sign-in for mosque committees: email or mobile number, then the 6-digit code sent to it.
 * The server's operator can use its admin token instead.
 */
export function SignInCard({ intro }: { intro: string }) {
  const t = useTheme();
  const [step, setStep] = useState<'who' | 'code' | 'token'>('who');
  const [who, setWho] = useState('');
  const [code, setCode] = useState('');
  const [token, setToken] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [devCode, setDevCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const send = () =>
    run(async () => {
      if (!who.trim()) throw new Error('Enter your email address or mobile number.');
      const r = await startSignIn(who.trim());
      setSentTo(r.to);
      setDevCode(r.devCode ?? '');
      setCode('');
      setStep('code');
    });
  const verify = () => run(async () => void (await verifyCode(who.trim(), code.trim())));
  const admin = () =>
    run(async () => {
      if (!(await signInWithAdminToken(token))) throw new Error('That admin token is not right.');
    });

  return (
    <Card style={{ gap: 12 }}>
      <Text style={{ color: t.muted, lineHeight: 20 }}>{intro}</Text>
      {step === 'who' && (
        <>
          <Field
            label="Email or mobile number"
            value={who}
            onChangeText={setWho}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            autoComplete="email"
            placeholder="name@example.org or 98765 43210"
            onSubmitEditing={send}
            error={error}
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            <Button label={busy ? 'Sending…' : 'Send a sign-in code'} icon="check" onPress={send} />
            <Button label="Use the server’s admin token" kind="secondary" onPress={() => (setError(''), setStep('token'))} />
          </View>
        </>
      )}
      {step === 'code' && (
        <>
          <Text style={{ color: t.text }} accessibilityLiveRegion="polite">
            We sent a 6-digit code to <Text style={{ fontWeight: '700' }}>{sentTo}</Text>. It works for 10 minutes.
          </Text>
          {devCode ? <Text style={{ color: t.gold, fontSize: 13 }}>Development server: your code is {devCode}</Text> : null}
          <Field label="Code" value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" autoComplete="one-time-code" maxLength={6} onSubmitEditing={verify} error={error} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            <Button label={busy ? 'Checking…' : 'Sign in'} icon="check" onPress={verify} />
            <Button label="Send a new code" kind="secondary" onPress={send} />
            <Button label="Change address" kind="secondary" onPress={() => (setError(''), setStep('who'))} />
          </View>
        </>
      )}
      {step === 'token' && (
        <>
          <Field label="Admin token" value={token} onChangeText={setToken} secureTextEntry autoCapitalize="none" autoCorrect={false} onSubmitEditing={admin} error={error} hint="ADMIN_TOKEN in the khutbah server’s settings. Kept on this device only." />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            <Button label="Sign in" icon="shield" onPress={admin} />
            <Button label="Use email or phone" kind="secondary" onPress={() => (setError(''), setStep('who'))} />
          </View>
        </>
      )}
    </Card>
  );
}
