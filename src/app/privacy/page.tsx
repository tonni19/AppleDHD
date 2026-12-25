import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { FONT } from '@/lib/constants';

export const metadata: Metadata = { title: 'Privacy and terms · AppleDHD', description: 'What AppleDHD keeps, where it keeps it, and what goes to Google when you sign in.' };

const A = ({ to, children }: { to: string; children: ReactNode }) => <a href={to} style={{ color: 'var(--red-ink, var(--title))', textDecoration: 'underline', textUnderlineOffset: 3 }}>{children}</a>;
const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section style={{ marginTop: 30 }}>
    <h2 style={{ margin: '0 0 8px', fontFamily: FONT.display, fontWeight: 700, fontSize: 21, lineHeight: 1.2, color: 'var(--title)' }}>{title}</h2>
    <div style={{ display: 'grid', gap: 10 }}>{children}</div>
  </section>
);

/** Written for the people who use the app, and for Google, who asks for it before anybody can sign in. */
export default function Privacy() {
  return (
    <main style={{ height: '100dvh', overflowY: 'auto', background: 'var(--card, #fffaf5)', color: 'var(--text)', fontFamily: FONT.body, fontWeight: 600, fontSize: 16, lineHeight: 1.6 }}>
      <div style={{ maxWidth: 680, margin: '0 auto', padding: 'max(28px, env(safe-area-inset-top)) 22px 64px' }}>
        <A to="/">Back to the planner</A>
        <h1 style={{ margin: '18px 0 6px', fontFamily: FONT.display, fontWeight: 700, fontSize: 34, lineHeight: 1.1, color: 'var(--title)' }}>Privacy</h1>
        <p>Last changed on 25 December 2026. This covers the AppleDHD website and the apps for Windows, Android, iPhone and iPad.</p>

        <Part title="In short">
          <p>Your planner is kept on your own device. If you sign in with Google, it is also kept in your own Google Drive, so that your devices can share it. We have no server that stores it, and we cannot read it. There are no ads and there is no tracking.</p>
        </Part>
        <Part title="On your device">
          <p>Tasks, goals, notes, budget, cycle dates and settings are saved in the app, or in your browser if you use the website. They leave the device only if you sign in with Google, make a backup file yourself, or have your phone&apos;s own backup switched on.</p>
        </Part>
        <Part title="When you sign in with Google">
          <p>Signing in is optional. AppleDHD then asks Google for two things:</p>
          <ul style={{ margin: 0, paddingLeft: 22, listStyle: 'disc', display: 'grid', gap: 8 }}>
            <li><b>Your email address,</b> to show you which account is in use. It is saved on that device.</li>
            <li><b>Its own folder in your Google Drive.</b> Each of your devices keeps one file there with a copy of your planner and the name of the device. AppleDHD can open only this folder. It cannot see your other files.</li>
          </ul>
          <p>The planner goes straight from your device to Google and back. This data is used only to keep your devices the same. It is not sold, not shared with anybody, not used for ads, not used to train AI, and not read by people.</p>
          <p>The permission Google gives is kept on your device. On the website it is kept in your browser, in an encrypted cookie. Our website uses that cookie to ask Google for a pass that lasts an hour. It does not save the cookie, the pass or your email address.</p>
          <p>The use of information received from Google APIs follows the <A to="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</A>, including the Limited Use requirements.</p>
        </Part>
        <Part title="Stopping, and deleting">
          <ul style={{ margin: 0, paddingLeft: 22, listStyle: 'disc', display: 'grid', gap: 8 }}>
            <li>Settings, <b>sign out on this device</b>: this device stops sharing. Nothing is deleted.</li>
            <li>Settings, <b>delete the copy in google drive</b>: every file AppleDHD keeps in your Drive is deleted. The planner on your devices stays.</li>
            <li>You can take the permission back at any time in <A to="https://myaccount.google.com/connections">your Google account</A>.</li>
            <li>To delete the planner from a device, remove the app, or clear the website&apos;s data in your browser.</li>
          </ul>
        </Part>
        <Part title="What else goes online">
          <p>The website is hosted by Vercel. Like every web host, Vercel receives your IP address and the kind of browser you use when a page loads. The Windows and Android apps ask GitHub whether there is a newer version. They send nothing about you or your planner, and you can switch this off in Settings.</p>
        </Part>
        <Part title="Terms">
          <p>AppleDHD is free to use, and comes as it is, without a guarantee that it always works. Keep a backup of what matters to you. It is a planner, not medical advice or treatment. Cycle dates are estimates and should not be used as birth control. The <A to="https://github.com/tonni19/AppleDHD/blob/main/LICENSE">licence</A> says what may be done with the code and the drawings.</p>
        </Part>
        <Part title="Questions and changes">
          <p>Ask on <A to="https://github.com/tonni19/AppleDHD/issues">GitHub</A>. That page is public, so please leave out anything private. If this page changes, the date at the top changes too.</p>
        </Part>
      </div>
    </main>
  );
}
