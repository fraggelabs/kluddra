package app.kluddra.android.ui.onboarding

import java.util.Locale

data class FormattedSetupCode(
    val text: String,
    val cursor: Int
)

/**
 * Formats auto-generated Kluddra setup codes (`KLUD-XXXX-XXXX-XXXX`) live as the user types or pastes:
 * uppercases characters and inserts hyphens every 4 characters while preserving exact cursor position.
 *
 * Custom `KLUDDRA_ADMIN_SETUP_TOKEN` values that do not match the `KLUD...` format are passed through
 * untouched so case-sensitive custom tokens continue to work seamlessly.
 */
object SetupCodeFormatter {
    private const val GENERATED_PREFIX = "KLUD"
    private const val MAX_GENERATED_ALNUM = 16

    fun format(raw: String): String = formatWithCursor(raw, raw.length).text

    fun formatWithCursor(raw: String, cursor: Int): FormattedSetupCode {
        val clampedCursor = cursor.coerceIn(0, raw.length)
        val compact = raw.filterNot { it == '-' || it.isWhitespace() }

        val shouldFormat = compact.length in 4..MAX_GENERATED_ALNUM &&
            compact.startsWith(GENERATED_PREFIX, ignoreCase = true) &&
            compact.all { it.isLetterOrDigit() }

        if (!shouldFormat) {
            return FormattedSetupCode(text = raw, cursor = clampedCursor)
        }

        val alnumBeforeCursor = raw.substring(0, clampedCursor).count { it != '-' && !it.isWhitespace() }
        val upper = compact.uppercase(Locale.US)
        val formatted = upper.chunked(4).joinToString("-")

        var seen = 0
        var newCursor = 0
        while (newCursor < formatted.length && seen < alnumBeforeCursor) {
            if (formatted[newCursor] != '-') {
                seen++
            }
            newCursor++
        }

        return FormattedSetupCode(text = formatted, cursor = newCursor)
    }
}
