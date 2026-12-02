{{-- Database backup email (admin). Inline styles for email apps. --}}
<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width, initial-scale=1.0"/></head>
<body style="margin:0;padding:0;background:#f4f4f7;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f7;"><tr><td align="center" style="padding:32px 12px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:2rem 0.75rem 2rem 0.75rem;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
      <tr><td style="height:6px;background:#4A3AFF;font-size:0;line-height:0;">&nbsp;</td></tr>
      <tr><td style="padding:28px 40px 12px;">
        <p style="margin:0 0 6px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#4A3AFF;font-weight:700;">Database backup</p>
        <p style="margin:0;font-size:20px;font-weight:700;color:#0F172A;">{{ $file }}</p>
        <p style="margin:6px 0 0;font-size:14px;color:#64748b;">{{ $size }} · {{ $tables }} tables · {{ $trigger }}@if($parts > 1) · part {{ $part }} of {{ $parts }}@endif</p>
      </td></tr>
      <tr><td style="padding:12px 40px 8px;font-size:15px;line-height:1.7;color:#374151;">
        @if($parts > 1)
          <p style="margin:0 0 16px;">This backup was too big for one email, so it was split into <strong>{{ $parts }} parts</strong> sent as {{ $parts }} separate emails. This is <strong>part {{ $part }} of {{ $parts }}</strong> — attached as <strong>{{ $partName }}</strong>. Keep all {{ $parts }} emails.</p>
          <p style="margin:0 0 16px;">To rebuild the backup, save all parts into one folder, then either open <strong>{{ $file }}.001</strong> with 7-Zip (it joins the parts automatically), or join them first:<br/>
            Windows: <code>copy /b {{ $file }}.001+{{ $file }}.002 {{ $file }}</code> (list every part)<br/>
            Mac/Linux: <code>cat {{ $file }}.0* &gt; {{ $file }}</code></p>
        @else
          <p style="margin:0 0 16px;">The backup is attached to this email as <strong>{{ $file }}</strong>. It stays here — download it any time.</p>
        @endif
        <p style="margin:0 0 8px;font-weight:700;color:#0F172A;">How to restore or import it</p>
        <ol style="margin:0 0 16px;padding-left:20px;">
          <li style="margin-bottom:6px;">Open the zip with <strong>7-Zip</strong> (Windows), <strong>Keka</strong> (Mac) or <code>7z x {{ $file }}</code> and enter the backup password (BACKUP_PASSWORD on the server). Windows' built-in unzip can't open encrypted zips.</li>
          <li style="margin-bottom:6px;">Inside is <strong>{{ $sqlName }}</strong> — a standard MySQL dump.</li>
          <li style="margin-bottom:6px;">Import it into any MySQL / MariaDB database: phpMyAdmin → <em>Import</em> → choose the .sql file, or MySQL Workbench → <em>Data Import</em>, or <code>mysql -u USER -p DATABASE &lt; {{ $sqlName }}</code>.</li>
        </ol>
        <p style="margin:0 0 16px;font-size:13px;color:#64748b;">Keep this email private — the backup contains all student records. The password is never sent by email.</p>
      </td></tr>
      <tr><td style="padding:18px 40px;background:#f8f9fb;border-top:1px solid #eef0f4;text-align:center;font-size:12px;color:#94a3b8;">Learnexity · automatic backups</td></tr>
    </table>
  </td></tr></table>
</body>
</html>
