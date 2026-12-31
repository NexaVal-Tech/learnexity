<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\EmailTemplate;
use App\Support\EmailSwitches;
use App\Support\EmailTemplateRegistry;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Mail;

/**
 * Website CMS → Emails. Admins edit the subject and (optionally) the
 * heading / body / button of each transactional email. Placeholders like
 * {first_name} are filled when the email is sent.
 */
class AdminEmailTemplateController extends Controller
{
    private function viewData(string $key, array $input): array
    {
        $def = EmailTemplateRegistry::get($key)['defaults'];

        return EmailTemplate::viewData(
            heading: ($input['heading'] ?? '') !== '' ? $input['heading'] : $def['heading'],
            body: ($input['body'] ?? '') !== '' ? $input['body'] : $def['body'],
            button: array_key_exists('button_label', $input) && $input['button_label'] !== null ? $input['button_label'] : $def['button'],
            vars: EmailTemplateRegistry::sampleVars($key),
            buttonUrl: rtrim((string) config('app.frontend_url', 'https://learnexity.org'), '/'),
        );
    }

    // GET /api/admin/cms/emails
    public function index()
    {
        $rows = EmailTemplate::all()->keyBy('key');
        $list = [];
        foreach (EmailTemplateRegistry::all() as $key => $def) {
            $row = $rows[$key] ?? null;
            $list[] = [
                'key'         => $key,
                'label'       => $def['label'],
                'group'       => $def['group'],
                'description' => $def['description'],
                'customized'  => $this->hasCustomText($row),
                'customize_body' => (bool) $row?->customize_body,
                'enabled'     => EmailSwitches::isEnabled($key),
                'locked'      => EmailSwitches::isLocked($key),
                'admin_sent'  => in_array($key, EmailSwitches::ADMIN_SENT, true),
                'updated_at'  => $row?->updated_at,
            ];
        }
        return response()->json(['templates' => $list, 'all_paused' => EmailSwitches::allPaused()]);
    }

    // PUT /api/admin/cms/emails/{key}/enabled  { enabled: bool }
    public function setEnabled(Request $request, string $key)
    {
        abort_unless(EmailTemplateRegistry::get($key), 404);
        $data = $request->validate(['enabled' => 'required|boolean']);
        if (EmailSwitches::isLocked($key)) {
            return response()->json(['message' => 'This email is needed for sign-ups and payments, so it is always sent.'], 422);
        }
        EmailTemplate::updateOrCreate(['key' => $key], ['enabled' => (bool) $data['enabled'], 'updated_by' => $request->user()?->id]);
        EmailTemplate::flushCache();

        return response()->json([
            'message' => $data['enabled'] ? 'Email turned on — it will be sent again.' : 'Email turned off — it will not be sent.',
            'enabled' => (bool) $data['enabled'],
        ]);
    }

    // PUT /api/admin/cms/email-switches/pause-all  { paused: bool }
    public function setAllPaused(Request $request)
    {
        $data = $request->validate(['paused' => 'required|boolean']);
        EmailTemplate::updateOrCreate(['key' => EmailSwitches::MASTER_KEY], ['enabled' => ! $data['paused'], 'updated_by' => $request->user()?->id]);
        EmailTemplate::flushCache();

        return response()->json([
            'message' => $data['paused'] ? 'All emails paused (except sign-up verification, payment confirmations and emails you send yourself).' : 'Emails resumed.',
            'all_paused' => (bool) $data['paused'],
        ]);
    }

    private function hasCustomText(?EmailTemplate $row): bool
    {
        return $row !== null && ($row->customize_body || trim((string) $row->subject) !== ''
            || trim((string) $row->heading) !== '' || trim((string) $row->body) !== '' || trim((string) $row->button_label) !== '');
    }

    // GET /api/admin/cms/emails/{key}
    public function show(string $key)
    {
        $def = EmailTemplateRegistry::get($key);
        abort_unless($def, 404);
        $row = EmailTemplate::where('key', $key)->first();

        return response()->json([
            'key'          => $key,
            'label'        => $def['label'],
            'description'  => $def['description'],
            'placeholders' => collect($def['placeholders'])->map(fn ($p, $name) => ['name' => $name, 'label' => $p[0], 'sample' => $p[1]])->values(),
            'defaults'     => $def['defaults'],
            'enabled'      => EmailSwitches::isEnabled($key),
            'locked'       => EmailSwitches::isLocked($key),
            'all_paused'   => EmailSwitches::allPaused(),
            'admin_sent'   => in_array($key, EmailSwitches::ADMIN_SENT, true),
            'template'     => $this->hasCustomText($row) ? [
                'subject'        => $row->subject,
                'customize_body' => $row->customize_body,
                'heading'        => $row->heading,
                'body'           => $row->body,
                'button_label'   => $row->button_label,
                'updated_at'     => $row->updated_at,
            ] : null,
        ]);
    }

    // PUT /api/admin/cms/emails/{key}
    public function update(Request $request, string $key)
    {
        abort_unless(EmailTemplateRegistry::get($key), 404);

        $data = $request->validate([
            'subject'        => 'nullable|string|max:255',
            'customize_body' => 'boolean',
            'heading'        => 'nullable|string|max:255',
            'body'           => 'nullable|string|max:20000',
            'button_label'   => 'nullable|string|max:120',
        ]);

        $row = EmailTemplate::updateOrCreate(['key' => $key], [
            'subject'        => $data['subject'] ?? null,
            'customize_body' => (bool) ($data['customize_body'] ?? false),
            'heading'        => $data['heading'] ?? null,
            'body'           => $data['body'] ?? null,
            'button_label'   => $data['button_label'] ?? null,
            'updated_by'     => $request->user()?->id,
        ]);
        EmailTemplate::flushCache();

        return response()->json(['message' => 'Saved.', 'template' => $row]);
    }

    // DELETE /api/admin/cms/emails/{key} — back to the original email
    public function destroy(string $key)
    {
        abort_unless(EmailTemplateRegistry::get($key), 404);
        // Clears the custom wording only — the on/off switch is kept.
        $row = EmailTemplate::where('key', $key)->first();
        if ($row && $row->enabled === false) {
            $row->update(['subject' => null, 'customize_body' => false, 'heading' => null, 'body' => null, 'button_label' => null]);
        } elseif ($row) {
            $row->delete();
        }
        EmailTemplate::flushCache();

        return response()->json(['message' => 'Reset to the original email.']);
    }

    // POST /api/admin/cms/emails/{key}/preview — HTML of the customised layout with sample values
    public function preview(Request $request, string $key)
    {
        abort_unless(EmailTemplateRegistry::get($key), 404);
        $input = $request->only(['subject', 'heading', 'body', 'button_label']);
        $vars = EmailTemplateRegistry::sampleVars($key);
        $def = EmailTemplateRegistry::get($key)['defaults'];

        return response()->json([
            'subject' => EmailTemplate::fillPlaceholders(($input['subject'] ?? '') !== '' ? $input['subject'] : $def['subject'], $vars),
            'html'    => view('emails.cms_template', $this->viewData($key, $input))->render(),
        ]);
    }

    // POST /api/admin/cms/emails/{key}/test — send the customised layout to the admin
    public function test(Request $request, string $key)
    {
        abort_unless(EmailTemplateRegistry::get($key), 404);
        $to = $request->user()?->email;
        abort_unless($to, 422, 'Your admin account has no email address.');

        $input = $request->only(['subject', 'heading', 'body', 'button_label']);
        $vars = EmailTemplateRegistry::sampleVars($key);
        $def = EmailTemplateRegistry::get($key)['defaults'];
        $subject = '[Test] ' . EmailTemplate::fillPlaceholders(($input['subject'] ?? '') !== '' ? $input['subject'] : $def['subject'], $vars);
        $html = view('emails.cms_template', $this->viewData($key, $input))->render();

        Mail::html($html, fn ($m) => $m->to($to)->subject($subject));

        return response()->json(['message' => "Test email sent to {$to}."]);
    }
}
