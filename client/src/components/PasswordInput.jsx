import { useState } from 'react';

// A password box with a Show/Hide button inside it. Use it like a normal input.
export default function PasswordInput(props) {
  const [show, setShow] = useState(false);
  return (
    <div className="password-field">
      <input {...props} type={show ? 'text' : 'password'} />
      <button type="button" className="show-btn" onClick={() => setShow(s => !s)}
        aria-label={show ? 'Hide password' : 'Show password'}>
        {show ? 'Hide' : 'Show'}
      </button>
    </div>
  );
}
