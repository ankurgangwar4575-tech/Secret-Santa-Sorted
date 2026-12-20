import { useAuthenticator } from '@aws-amplify/ui-react';
import { Authenticator, ThemeProvider, createTheme } from '@aws-amplify/ui-react';
import { I18n } from 'aws-amplify/utils';

// Friendlier wording for common Cognito errors. Keys must match the exact
// English strings the auth machine surfaces; anything unmapped passes through.
I18n.putVocabulariesForLanguage('en', {
  'Incorrect username or password.':
    'That email and password do not match. Try again, or reset your password.',
  'Incorrect username or password':
    'That email and password do not match. Try again, or reset your password.',
  'User does not exist.':
    'We could not find an account with that email. Check the spelling or create one.',
  'User does not exist':
    'We could not find an account with that email. Check the spelling or create one.',
  'User is not confirmed.':
    'Please confirm your email first — we sent you a 6-digit code when you signed up.',
  'User is disabled.': 'This account has been disabled. Please contact support.',
  'Password attempts exceeded':
    'Too many tries. Please wait a moment and try again.',
  'Invalid verification code provided, please try again.':
    'That code is not right. Check it and try again, or request a new one.',
  'Invalid code received for user':
    'That code is not right. Check it and try again, or request a new one.',
  'Confirmation code expired':
    'That code has expired. Please request a new one.',
  'An account with the given email already exists.':
    'An account with that email already exists. Try signing in instead.',
  'Password does not conform to policy':
    'Password needs at least 8 characters, including a lowercase letter and a number.',
  'Attempt limit exceeded, please try after some time.':
    'Too many attempts. Please wait a little and try again.',
});

// Matches the Cognito pool in server/template.yaml: minimum 8 characters,
// lowercase letters and numbers required; uppercase and symbols optional.
const PASSWORD_HINT =
  'At least 8 characters, with a lowercase letter and a number. Capitals and symbols are optional.';

const EMAIL_PLACEHOLDER = 'you@example.com';

const formFields = {
  signIn: {
    username: {
      label: 'Email',
      placeholder: EMAIL_PLACEHOLDER,
      autocomplete: 'email',
      isRequired: true,
    },
  },
  signUp: {
    email: {
      label: 'Email',
      placeholder: EMAIL_PLACEHOLDER,
      autocomplete: 'email',
      isRequired: true,
    },
    password: {
      label: 'Password',
      placeholder: PASSWORD_HINT,
      autocomplete: 'new-password',
      isRequired: true,
    },
    confirm_password: {
      label: 'Confirm password',
      placeholder: 'Repeat your password',
      autocomplete: 'new-password',
      isRequired: true,
    },
  },
  forgotPassword: {
    username: {
      label: 'Email',
      placeholder: EMAIL_PLACEHOLDER,
      autocomplete: 'email',
      isRequired: true,
    },
  },
  confirmResetPassword: {
    confirmation_code: {
      label: 'Verification code',
      placeholder: '6-digit code',
      isRequired: true,
    },
    password: {
      label: 'New password',
      placeholder: PASSWORD_HINT,
      autocomplete: 'new-password',
      isRequired: true,
    },
    confirm_password: {
      label: 'Confirm new password',
      placeholder: 'Repeat your new password',
      autocomplete: 'new-password',
      isRequired: true,
    },
  },
  confirmSignUp: {
    confirmation_code: {
      label: 'Verification code',
      placeholder: '6-digit code',
      isRequired: true,
    },
  },
};

const theme = createTheme({
  name: 'secret-santa',
  tokens: {
    fonts: {
      default: {
        variable: { value: "'Nunito', system-ui, sans-serif" },
        static: { value: "'Nunito', system-ui, sans-serif" },
      },
    },
    colors: {
      primary: {
        10: { value: '#fdf1ee' },
        20: { value: '#fbe4dc' },
        30: { value: '#f6c6ba' },
        40: { value: '#f09f8c' },
        50: { value: '#e57454' },
        60: { value: '#d45336' },
        70: { value: '#b73e26' },
        80: { value: '#8f2b1c' },
        90: { value: '#6d1f14' },
        100: { value: '#4a130c' },
      },
      font: {
        primary: { value: '#33200f' },
        secondary: { value: '#6f5138' },
        tertiary: { value: '#8f2b1c' },
        link: { value: '#1e5c3a' },
      },
      background: {
        primary: { value: '#fffaf0' },
        secondary: { value: '#f7ecd7' },
        tertiary: { value: '#f3e2c8' },
      },
      border: {
        primary: { value: '#e9d3ac' },
        secondary: { value: '#d9bd8f' },
        focus: { value: '#d9a441' },
      },
    },
    components: {
      button: {
        borderRadius: { value: '14px' },
        fontWeight: { value: '800' },
        primary: {
          backgroundColor: { value: '{colors.primary.80.value}' },
          color: { value: '#fffaf0' },
          _hover: {
            backgroundColor: { value: '{colors.primary.90.value}' },
          },
        },
      },
      fieldcontrol: {
        borderRadius: { value: '12px' },
        borderColor: { value: '{colors.border.secondary.value}' },
        _focus: {
          borderColor: { value: '{colors.border.focus.value}' },
        },
      },
    },
  },
});

function GiftIcon() {
  return (
    <svg
      className="auth-gift"
      viewBox="0 0 48 48"
      width="44"
      height="44"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="6" y="20" width="36" height="24" rx="4" fill="#1e5c3a" />
      <rect x="6" y="14" width="36" height="10" rx="3" fill="#d9a441" />
      <rect x="20" y="14" width="8" height="30" fill="#f3d488" />
      <path
        d="M24 14c-6-8-14-4-14-4s2 8 8 8h6zm0 0c6-8 14-4 14-4s-2 8-8 8h-6z"
        fill="#c8503f"
      />
    </svg>
  );
}

const ROUTE_TITLES = {
  signIn: 'Welcome back',
  signUp: 'Create your account',
  confirmSignUp: 'Check your email',
  forgotPassword: 'Reset your password',
  confirmResetPassword: 'Choose a new password',
};

function AuthBrand() {
  const { route } = useAuthenticator((context) => [context.route]);
  const title = ROUTE_TITLES[route] || 'Secret Santa, Sorted';
  return (
    <div className="auth-brand">
      <GiftIcon />
      <p className="auth-brand__name">Secret Santa, Sorted</p>
      <p className="auth-brand__tagline">Draw names. Keep secrets. Spread joy.</p>
      <p className="auth-brand__route">{title}</p>
    </div>
  );
}

function CodeSentNote() {
  return (
    <p className="auth-note">
      We sent a 6-digit code to your email. Check your spam folder too.
    </p>
  );
}

const components = {
  SignIn: { Header: AuthBrand },
  SignUp: { Header: AuthBrand },
  ConfirmSignUp: { Header: AuthBrand, Footer: CodeSentNote },
  ForgotPassword: { Header: AuthBrand },
  ConfirmResetPassword: { Header: AuthBrand },
};

export default function AuthScreen({ children }) {
  return (
    <ThemeProvider theme={theme}>
      <div className="auth-page">
        <div className="auth-card-wrap">
          <section className="auth-form-panel" aria-label="Account access">
          <Authenticator
            loginMechanisms={['email']}
            formFields={formFields}
            components={components}
          >
            {children}
          </Authenticator>
          </section>
        </div>
      </div>
    </ThemeProvider>
  );
}
