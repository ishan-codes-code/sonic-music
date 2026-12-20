import { useRouter } from 'expo-router';
import { Eye, EyeOff, Lock, Mail, User } from 'lucide-react-native';
import React from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { useKeyboardAwareScroll } from '@/components/useKeyboardAwareScroll';
import { AuthFooter } from '../components/AuthFooter';
import { AuthHeader } from '../components/AuthHeader';
import { useSignup } from '../hooks/useSignup';
import { SecretInput } from '@/features/server/components/SecretInput';
import { Icon } from '@/components/ui/icon';

export interface SignupScreenProps {
  title?: string;
  subtitle?: string;
  /** Prefilled setup token (post-setup admin flow); opens the token field. */
  initialSetupToken?: string | null;
  /** Server the prefilled token was issued for; submit is blocked on mismatch. */
  initialSetupTokenServerUrl?: string | null;
}

export const SignupScreen = ({
  title = 'Join Sonic Music',
  subtitle = 'Create your account and start listening.',
  initialSetupToken = null,
  initialSetupTokenServerUrl = null,
}: SignupScreenProps = {}) => {
  const router = useRouter();
  const {
    scrollViewRef,
    onInputFocus,
    onContentSizeChange,
    keyboardBottomPadding,
  } = useKeyboardAwareScroll();
  const {
    name, setName,
    email, setEmail,
    password, setPassword,
    showPassword, setShowPassword,
    tokenVisible, toggleTokenField,
    setupToken, setSetupToken,
    clearFieldError,
    isLoading,
    handleSignup,
    displayError,
  } = useSignup({ initialSetupToken, initialSetupTokenServerUrl });

  return (
    <KeyboardAvoidingView
  behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
  className="flex-1 bg-[#0a0a0a]"
>
  <SafeAreaView className="flex-1">
    <ScrollView
      ref={scrollViewRef}
      contentContainerStyle={{
        paddingHorizontal: 24,
        paddingBottom: 40 + keyboardBottomPadding,
      }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets={true}
      onContentSizeChange={onContentSizeChange}
    >
          <AuthHeader
            title={title}
            subtitle={subtitle}
            image="signup"
          />

          {/* Error */}
          {displayError ? (
            <View className="mb-4 rounded-md border border-red-500/20 bg-red-500/[0.08] px-4 py-3">
              <Text className="text-[13px] text-red-400">{displayError}</Text>
            </View>
          ) : null}

          {/* Name */}
          <View className="mb-3.5">
            <Text className="mb-1.5 text-[10px] font-heading uppercase tracking-[2px] text-muted-foreground">
              Full Name
            </Text>
            <View className="h-[50px] flex-row items-center gap-2.5 rounded-md border border-border bg-card px-3.5">
              <Icon as={User} size={16} className='text-muted-foreground' strokeWidth={1.8} />

              <Input
                className="h-full flex-1 border-0 bg-transparent text-[14px] font-display text-foreground shadow-none"
                placeholder="John Doe"
                placeholderTextColor="#252525"
                value={name}
                onChangeText={(t) => { setName(t); clearFieldError(); }}
                autoCapitalize="words"
                editable={!isLoading}
                onFocus={onInputFocus}
              />
            </View>
          </View>

          {/* Email */}
          <View className="mb-3.5">
            <Text className="mb-1.5 text-[10px] font-heading uppercase tracking-[2px] text-muted-foreground">
              Email Address
            </Text>
            <View className="h-[50px] flex-row items-center gap-2.5 rounded-md border border-border bg-card px-3.5">
              <Icon as={Mail} size={16} className='text-muted-foreground' strokeWidth={1.8} />

              <Input
                className="h-full flex-1 border-0 bg-transparent text-[14px] font-display text-foreground shadow-none"
                placeholder="name@email.com"
                placeholderTextColor="#252525"
                value={email}
                onChangeText={(t) => { setEmail(t); clearFieldError(); }}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                editable={!isLoading}
                onFocus={onInputFocus}
              />
            </View>
          </View>

          {/* Password */}
          <View className="mb-5">
            <Text className="mb-1.5 text-[10px] font-heading uppercase tracking-[2px] text-muted-foreground">
              Password
            </Text>
            <View className="h-[50px] flex-row items-center gap-2.5 rounded-md border border-border bg-card px-3.5">
              <Icon as={Lock} size={16} className='text-muted-foreground' strokeWidth={1.8} />

              <Input
                className="h-full flex-1 border-0 bg-transparent text-[14px] font-display text-foreground shadow-none"
                placeholder="••••••••"
                placeholderTextColor="#252525"
                value={password}
                onChangeText={(t) => { setPassword(t); clearFieldError(); }}
                secureTextEntry={!showPassword}
                editable={!isLoading}
                onFocus={onInputFocus}
              />
              <Pressable
                onPress={() => setShowPassword(!showPassword)}
                hitSlop={8}
              >
                {showPassword
                  ? <Icon as={EyeOff} size={16} className='text-muted-foreground' strokeWidth={1.8} />
                  : <Icon as={Eye} size={16} className='text-muted-foreground' strokeWidth={1.8} />}
              </Pressable>
            </View>
          </View>

          {/* CTA */}
          <Pressable
            onPress={handleSignup}
            disabled={isLoading}
            className="h-[52px] w-full items-center justify-center rounded-md bg-amber-300"
            style={({ pressed }) => ({ opacity: pressed || isLoading ? 0.8 : 1 })}
          >
            {isLoading
              ? <ActivityIndicator color="#0a0a0a" size="small" />
              : <Text className="text-[15px] font-display  text-secondary]">Create Account</Text>
            }
          </Pressable>

          {/* Optional setup token for admin signup (hidden by default). */}
          <Pressable
            onPress={toggleTokenField}
            disabled={isLoading}
            accessibilityRole="button"
            accessibilityLabel={tokenVisible ? 'Hide admin token' : 'Have an admin token?'}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
            className="mt-4 items-center"
          >
            <Text className="text-[13px] font-heading text-amber-300">
              {tokenVisible ? 'Hide admin token' : 'Have an admin token?'}
            </Text>
          </Pressable>

          {tokenVisible ? (
            <View className="mt-4">
              <SecretInput
                label="Setup Token"
                value={setupToken}
                onChangeText={(t) => { setSetupToken(t); clearFieldError(); }}
                placeholder="Paste your setup token"
                editable={!isLoading}
                onFocus={onInputFocus}
                hint="Keep your setup token safe. Anyone with it can create an admin account."
              />
            </View>
          ) : null}

          <AuthFooter
            prompt="Already have an account?"
            actionLabel="Login"
            onPress={() => router.push('/login')}
          />
        </ScrollView>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
};