package app.kluddra.android.ui.onboarding

import org.junit.Assert.assertEquals
import org.junit.Test

class SetupCodeFormatterTest {

    @Test
    fun `formats generated setup code progressively while typing`() {
        assertEquals(FormattedSetupCode("KLUD", 4), SetupCodeFormatter.formatWithCursor("klud", 4))
        assertEquals(FormattedSetupCode("KLUD-A", 6), SetupCodeFormatter.formatWithCursor("kluda", 5))
        assertEquals(FormattedSetupCode("KLUD-ABCD", 9), SetupCodeFormatter.formatWithCursor("kludabcd", 8))
        assertEquals(FormattedSetupCode("KLUD-ABCD-E", 11), SetupCodeFormatter.formatWithCursor("klud-abcde", 10))
        assertEquals(
            FormattedSetupCode("KLUD-ABCD-EFGH-JKLM", 19),
            SetupCodeFormatter.formatWithCursor("kludabcdefghjklm", 16)
        )
    }

    @Test
    fun `formats pasted lowercase code with spaces or hyphens`() {
        assertEquals(
            "KLUD-7F3A-92C1-4B8E",
            SetupCodeFormatter.format("  klud 7f3a 92c1 4b8e  ")
        )
        assertEquals(
            "KLUD-7F3A-92C1-4B8E",
            SetupCodeFormatter.format("klud-7f3a-92c1-4b8e")
        )
    }

    @Test
    fun `backspace past hyphen never traps cursor`() {
        assertEquals(
            FormattedSetupCode("KLUD", 4),
            SetupCodeFormatter.formatWithCursor("KLUD-", 5)
        )
        assertEquals(
            FormattedSetupCode("KLUD-ABCD", 9),
            SetupCodeFormatter.formatWithCursor("KLUD-ABCD-", 10)
        )
    }

    @Test
    fun `preserves cursor when editing in the middle`() {
        // User inserted 'X' after 'AB' in "KLUD-ABCD" -> "KLUD-ABXCD" with cursor after 'X' (index 8)
        assertEquals(
            FormattedSetupCode("KLUD-ABXC-D", 8),
            SetupCodeFormatter.formatWithCursor("KLUD-ABXCD", 8)
        )
    }

    @Test
    fun `leaves custom non-KLUD admin setup tokens untouched`() {
        val custom = "MyCustom-SecretToken-99"
        assertEquals(
            FormattedSetupCode(custom, custom.length),
            SetupCodeFormatter.formatWithCursor(custom, custom.length)
        )
    }
}
