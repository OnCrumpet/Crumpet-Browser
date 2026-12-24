// What a page asks through the engine: its lists, its dates, its messages and
// yes/no questions, a server's name and password, a file. The engine draws
// none of these itself on Android and takes silence for "no", so each is an
// ordinary Android dialog, which a remote, a controller and a finger all work.
//
// A name and password typed here go to the engine for that one request and
// nowhere else: not kept, not logged (Hard rule 10).
package io.github.oncrumpet.browser

import android.app.Activity
import android.app.AlertDialog
import android.app.DatePickerDialog
import android.app.Dialog
import android.app.TimePickerDialog
import android.content.DialogInterface
import android.content.Intent
import android.net.Uri
import android.text.InputType
import android.text.format.DateFormat
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.webkit.MimeTypeMap
import android.widget.ArrayAdapter
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ListView
import android.widget.TextView
import io.github.oncrumpet.browser.Words.l
import org.mozilla.geckoview.AllowOrDeny
import org.mozilla.geckoview.GeckoResult
import org.mozilla.geckoview.GeckoSession
import org.mozilla.geckoview.GeckoSession.PromptDelegate
import org.mozilla.geckoview.GeckoSession.PromptDelegate.AuthPrompt.AuthOptions
import org.mozilla.geckoview.GeckoSession.PromptDelegate.BasePrompt
import org.mozilla.geckoview.GeckoSession.PromptDelegate.PromptResponse
import java.time.LocalDateTime
import java.time.ZoneId

class Questions(
    private val activity: Activity,
    /** Whether the page is what the person is looking at. A page behind Home or the menu asks nothing. */
    private val inFront: () -> Boolean,
    /** The site in front, named where the engine gives no title of its own. */
    private val site: () -> String,
    /** The Menu key, pressed while a question is up. */
    private val menu: () -> Unit,
    /** Opens Android's own chooser and hands back its answer. False when the device has none. */
    private val choose: (Intent, (Intent?) -> Unit) -> Boolean,
    private val notice: (String) -> Unit,
) : PromptDelegate {
    val asking = Asking()
    private var up: Question? = null

    /** Closes what is up, with no answer: the person has gone elsewhere, or the window is going. */
    fun close() = up?.nothing()

    /** A question on its way to one answer, given once. */
    private inner class Question(private var prompt: BasePrompt) {
        val result = GeckoResult<PromptResponse>()
        private var dialog: Dialog? = null
        private var done = false

        fun answer(response: PromptResponse) {
            if (done) return
            done = true
            if (up === this) up = null
            result.complete(response)
            dialog?.dismiss()
        }

        fun nothing() {
            if (!done) answer(prompt.dismiss())
        }

        /** Shows the dialog. Closed with no answer (Back, or a press beside it), the page hears that there was none. */
        fun show(next: Dialog, again: ((BasePrompt) -> Unit)? = null) {
            val before = dialog
            dialog = next
            before?.dismiss()
            next.setOnDismissListener { if (dialog === next) nothing() }
            // The menu must stay in reach: a page that asks without end would otherwise hold every key.
            next.setOnKeyListener { _, code, event ->
                (Keys.use(code) == KeyUse.Menu).also {
                    if (it && event.action == KeyEvent.ACTION_UP) {
                        nothing()
                        menu()
                    }
                }
            }
            prompt.delegate = object : PromptDelegate.PromptInstanceDelegate {
                // The page took its question back (it went away, or the list lost its place).
                override fun onPromptDismiss(prompt: BasePrompt) = nothing()

                // The page changed its list while it was open.
                override fun onPromptUpdate(prompt: BasePrompt) {
                    if (done || again == null) return
                    this@Question.prompt = prompt
                    again(prompt)
                }
            }
            next.show()
        }
    }

    private fun none(prompt: BasePrompt): GeckoResult<PromptResponse> = GeckoResult.fromValue(prompt.dismiss())

    private fun ask(prompt: BasePrompt, show: (Question) -> Unit): GeckoResult<PromptResponse> {
        if (activity.isFinishing || activity.isDestroyed || !inFront()) return none(prompt)
        return Question(prompt).also { up = it }.also(show).result
    }

    private fun titled(title: String?): AlertDialog.Builder = AlertDialog.Builder(activity).setTitle(if (title.isNullOrBlank()) site() else title)

    // ---- Leaving, and sending a form again ----

    /**
     * A page may never hold the person: going Back, reloading and another
     * address always happen, and the page's own "leave?" is not asked
     * (docs/DECISIONS.md, 2026-12-24).
     */
    override fun onBeforeUnloadPrompt(session: GeckoSession, prompt: PromptDelegate.BeforeUnloadPrompt): GeckoResult<PromptResponse> =
        GeckoResult.fromValue(prompt.confirm(AllowOrDeny.ALLOW))

    override fun onRepostConfirmPrompt(session: GeckoSession, prompt: PromptDelegate.RepostConfirmPrompt): GeckoResult<PromptResponse> = ask(prompt) { q ->
        q.show(
            titled(l("Send it again?"))
                .setMessage(l("This page came from a form. Loading it again sends the form again, which can repeat an order or a message."))
                .setPositiveButton(l("Send again")) { _, _ -> q.answer(prompt.confirm(AllowOrDeny.ALLOW)) }
                .setNegativeButton(l("Cancel")) { _, _ -> q.answer(prompt.confirm(AllowOrDeny.DENY)) }
                .create(),
        )
    }

    // ---- A page's messages and questions ----

    /** These three a page can put up at any time and as often as it likes, so from the second on the person can end them. */
    private fun message(prompt: BasePrompt, text: String?, show: (Question, AlertDialog.Builder) -> Unit): GeckoResult<PromptResponse> {
        if (asking.quiet) return none(prompt)
        return ask(prompt) { q ->
            val dialog = titled(prompt.title).setMessage(text ?: "")
            if (asking.offerToStop())
                dialog.setNeutralButton(l("Stop this page asking")) { _, _ ->
                    asking.quiet = true
                    q.nothing()
                }
            show(q, dialog)
        }
    }

    override fun onAlertPrompt(session: GeckoSession, prompt: PromptDelegate.AlertPrompt): GeckoResult<PromptResponse> =
        message(prompt, prompt.message) { q, dialog -> q.show(dialog.setPositiveButton(l("OK")) { _, _ -> q.nothing() }.create()) }

    override fun onButtonPrompt(session: GeckoSession, prompt: PromptDelegate.ButtonPrompt): GeckoResult<PromptResponse> =
        message(prompt, prompt.message) { q, dialog ->
            q.show(
                dialog
                    .setPositiveButton(l("OK")) { _, _ -> q.answer(prompt.confirm(PromptDelegate.ButtonPrompt.Type.POSITIVE)) }
                    .setNegativeButton(l("Cancel")) { _, _ -> q.answer(prompt.confirm(PromptDelegate.ButtonPrompt.Type.NEGATIVE)) }
                    .create(),
            )
        }

    override fun onTextPrompt(session: GeckoSession, prompt: PromptDelegate.TextPrompt): GeckoResult<PromptResponse> =
        message(prompt, prompt.message) { q, dialog ->
            val field = field(prompt.defaultValue, null, InputType.TYPE_CLASS_TEXT)
            q.show(
                dialog.setView(column(field))
                    .setPositiveButton(l("OK")) { _, _ -> q.answer(prompt.confirm(field.text.toString())) }
                    .setNegativeButton(l("Cancel")) { _, _ -> q.nothing() }
                    .create(),
            )
        }

    private fun field(value: String?, hint: String?, type: Int) = EditText(activity).apply {
        inputType = type
        setText(value ?: "")
        this.hint = hint
        setSingleLine()
        // Single-line asks for ordinary text again; a password must stay one.
        inputType = type
    }

    private fun column(vararg fields: View) = LinearLayout(activity).apply {
        orientation = LinearLayout.VERTICAL
        val side = (24 * resources.displayMetrics.density).toInt()
        setPadding(side, 0, side, 0)
        for (f in fields) addView(f, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
    }

    // ---- A server's name and password ----

    override fun onAuthPrompt(session: GeckoSession, prompt: PromptDelegate.AuthPrompt): GeckoResult<PromptResponse> {
        val options = prompt.authOptions
        fun has(flag: Int) = options.flags and flag != 0
        // Asked by something another site put in the page (a picture), it would look like the page's own question.
        if (has(AuthOptions.Flags.CROSS_ORIGIN_SUB_RESOURCE)) return none(prompt)
        return ask(prompt) { q ->
            // Shown as typed, and not guessed at or learned by the keyboard.
            val name = field(options.username, l("Name"), InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD)
            val password = field(options.password, l("Password"), InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD)
            val onlyPassword = has(AuthOptions.Flags.ONLY_PASSWORD)
            val text = listOfNotNull(
                l("That was not accepted.").takeIf { has(AuthOptions.Flags.PREVIOUS_FAILED) },
                prompt.message,
                l("This address is not encrypted: others on the network could read what you type.").takeIf { options.uri?.startsWith("http://") == true },
            ).joinToString("\n\n")
            val host = options.uri?.let { Uri.parse(it).host }
            q.show(
                titled(prompt.title?.takeIf { it.isNotBlank() } ?: host?.let { l("Sign in to {site}", "site" to it) })
                    .setMessage(text)
                    .setView(if (onlyPassword) column(password) else column(name, password))
                    .setPositiveButton(l("Sign in")) { _, _ ->
                        val typed = password.text.toString()
                        q.answer(if (onlyPassword) prompt.confirm(typed) else prompt.confirm(name.text.toString(), typed))
                    }
                    .setNegativeButton(l("Cancel")) { _, _ -> q.nothing() }
                    .create(),
            )
        }
    }

    // ---- Lists ----

    override fun onChoicePrompt(session: GeckoSession, prompt: PromptDelegate.ChoicePrompt): GeckoResult<PromptResponse> = ask(prompt) { q ->
        fun list(of: PromptDelegate.ChoicePrompt) {
            val lines = Answers.lines(of.choices)
            val several = of.type == PromptDelegate.ChoicePrompt.Type.MULTIPLE
            val builder = AlertDialog.Builder(activity).setAdapter(LinesAdapter(activity, lines, several), null)
            of.title?.takeIf { it.isNotBlank() }?.let { builder.setTitle(it) }
            if (several) {
                builder.setPositiveButton(l("OK")) { dialog, _ ->
                    val checked = (dialog as AlertDialog).listView.checkedItemPositions
                    q.answer(of.confirm(lines.filterIndexed { i, line -> !line.heading && checked.get(i) }.map { it.id }.toTypedArray()))
                }
                builder.setNegativeButton(l("Cancel")) { _, _ -> q.nothing() }
            }
            val dialog = builder.create()
            q.show(dialog) { list(it as PromptDelegate.ChoicePrompt) }
            dialog.listView.apply {
                choiceMode = if (several) ListView.CHOICE_MODE_MULTIPLE else ListView.CHOICE_MODE_SINGLE
                lines.forEachIndexed { i, line -> if (line.selected) setItemChecked(i, true) }
                // The one chosen now is where the person starts.
                setSelection(lines.indexOfFirst { it.selected }.coerceAtLeast(0))
                if (!several) setOnItemClickListener { _, _, at, _ -> q.answer(of.confirm(lines[at].id)) }
            }
        }
        list(prompt)
    }

    /** A page's list as Android draws one, with its groups' names between the choices. */
    private class LinesAdapter(activity: Activity, private val lines: List<Line>, private val several: Boolean) :
        ArrayAdapter<Line>(activity, 0, lines) {
        private val step = (16 * activity.resources.displayMetrics.density).toInt()

        override fun areAllItemsEnabled() = false
        override fun isEnabled(position: Int) = lines[position].enabled
        override fun getViewTypeCount() = 2
        override fun getItemViewType(position: Int) = if (lines[position].heading) 1 else 0

        override fun getView(position: Int, convertView: View?, parent: ViewGroup): View {
            val line = lines[position]
            val layout = when {
                line.heading -> android.R.layout.simple_list_item_1
                several -> android.R.layout.simple_list_item_multiple_choice
                else -> android.R.layout.simple_list_item_single_choice
            }
            val view = (convertView ?: android.view.LayoutInflater.from(context).inflate(layout, parent, false)) as TextView
            view.text = line.label
            view.isEnabled = line.enabled || line.heading
            view.alpha = if (line.enabled) 1f else 0.6f
            view.setPaddingRelative(step * (1 + line.depth), view.paddingTop, step, view.paddingBottom)
            return view
        }
    }

    // ---- Dates, times, colours ----

    override fun onDateTimePrompt(session: GeckoSession, prompt: PromptDelegate.DateTimePrompt): GeckoResult<PromptResponse> = ask(prompt) { q ->
        val kind = prompt.type
        val start = Answers.moment(kind, prompt.defaultValue) ?: LocalDateTime.now()
        fun answer(at: LocalDateTime) = q.answer(prompt.confirm(Answers.written(kind, at)))
        // A field can also be emptied, which the picker has no other way to say.
        fun shown(dialog: AlertDialog) {
            dialog.setButton(DialogInterface.BUTTON_NEUTRAL, l("Clear")) { _, _ -> q.answer(prompt.confirm("")) }
            q.show(dialog)
        }
        fun time(on: LocalDateTime) = shown(
            TimePickerDialog(activity, { _, hour, minute -> answer(on.withHour(hour).withMinute(minute)) }, start.hour, start.minute, DateFormat.is24HourFormat(activity)),
        )
        if (kind == PromptDelegate.DateTimePrompt.Type.TIME) time(start)
        else {
            val dialog = DatePickerDialog(activity, { _, year, month, day ->
                val on = start.withDayOfMonth(1).withYear(year).withMonth(month + 1).withDayOfMonth(day)
                if (kind == PromptDelegate.DateTimePrompt.Type.DATETIME_LOCAL) time(on) else answer(on)
            }, start.year, start.monthValue - 1, start.dayOfMonth)
            fun millis(at: LocalDateTime) = at.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
            val least = Answers.moment(kind, prompt.minValue)
            val most = Answers.moment(kind, prompt.maxValue)
            // For a month or a week the page names its first day, and the last one's own days would be shut out: the page checks that itself.
            val days = kind == PromptDelegate.DateTimePrompt.Type.DATE || kind == PromptDelegate.DateTimePrompt.Type.DATETIME_LOCAL
            if (days && (least == null || most == null || !most.isBefore(least))) {
                least?.let { dialog.datePicker.minDate = millis(it) }
                most?.let { dialog.datePicker.maxDate = millis(it) }
            }
            shown(dialog)
        }
    }

    /** Android has no colour picker of its own: the colour is typed. */
    override fun onColorPrompt(session: GeckoSession, prompt: PromptDelegate.ColorPrompt): GeckoResult<PromptResponse> = ask(prompt) { q ->
        val field = field(prompt.defaultValue, "#rrggbb", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS)
        q.show(
            titled(l("A colour, as #rrggbb")).setView(column(field))
                .setPositiveButton(l("OK")) { _, _ -> Answers.colour(field.text.toString())?.let { q.answer(prompt.confirm(it)) } ?: q.nothing() }
                .setNegativeButton(l("Cancel")) { _, _ -> q.nothing() }
                .create(),
        )
    }

    // ---- Files ----

    /** Android's own chooser, which gives Crumpet Browser the files picked and no others, so no permission is needed. */
    override fun onFilePrompt(session: GeckoSession, prompt: PromptDelegate.FilePrompt): GeckoResult<PromptResponse> {
        if (!inFront()) return none(prompt)
        if (prompt.type == PromptDelegate.FilePrompt.Type.FOLDER) {
            notice(l("Sending a whole folder is not in {app} for Android yet"))
            return none(prompt)
        }
        // A page names kinds of file as "image/*" or as ".pdf". If one of them is unknown here, all files are offered.
        val asked = prompt.mimeTypes.orEmpty().filter { it.isNotBlank() }
        val known = asked.mapNotNull { if (it.startsWith(".")) MimeTypeMap.getSingleton().getMimeTypeFromExtension(it.drop(1).lowercase()) else it }
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
            .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, prompt.type == PromptDelegate.FilePrompt.Type.MULTIPLE)
        if (known.isNotEmpty() && known.size == asked.size) intent.putExtra(Intent.EXTRA_MIME_TYPES, known.toTypedArray())
        val result = GeckoResult<PromptResponse>()
        val opened = choose(intent) { answer ->
            val several = answer?.clipData?.let { clip -> (0 until clip.itemCount).mapNotNull { clip.getItemAt(it).uri } }.orEmpty()
            val files = several.ifEmpty { listOfNotNull(answer?.data) }
            result.complete(
                when {
                    files.isEmpty() -> prompt.dismiss()
                    prompt.type == PromptDelegate.FilePrompt.Type.MULTIPLE -> prompt.confirm(activity, files.toTypedArray())
                    else -> prompt.confirm(activity, files.first())
                },
            )
        }
        if (opened) return result
        notice(l("This device has nothing to choose a file with"))
        return none(prompt)
    }
}
