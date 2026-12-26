package app.kluddra.android.ui.notes

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import app.kluddra.android.ui.theme.NoteColor
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.ZoneId
import java.time.ZonedDateTime
import java.util.Locale

class NoteDateFormatterAndColorsTest {

    private val utc = ZoneId.of("UTC")
    private val now = ZonedDateTime.of(2026, 11, 27, 19, 30, 0, 0, utc)
        .toInstant().toEpochMilli()

    private fun contrastRatio(a: Color, b: Color): Float {
        val l1 = maxOf(a.luminance(), b.luminance())
        val l2 = minOf(a.luminance(), b.luminance())
        return (l1 + 0.05f) / (l2 + 0.05f)
    }

    private fun perceptualDistance(a: Color, b: Color): Float {
        val dr = (a.red - b.red) * 255f
        val dg = (a.green - b.green) * 255f
        val db = (a.blue - b.blue) * 255f
        return kotlin.math.sqrt(2f * dr * dr + 4f * dg * dg + 3f * db * db) / 3f
    }

    @Test
    fun noteColorPalette_hasFifteenDistinctEntriesIncludingNewPastels() {
        assertEquals(15, NoteColor.entries.size)
        assertEquals(15, NoteColor.entries.map { it.key }.toSet().size)
        assertEquals(NoteColor.MINT, NoteColor.fromKey("mint"))
        assertEquals(NoteColor.PEACH, NoteColor.fromKey("peach"))
        assertEquals(NoteColor.SAND, NoteColor.fromKey("sand"))
        assertEquals(NoteColor.LILAC, NoteColor.fromKey("lilac"))
        assertEquals(NoteColor.LEMON, NoteColor.fromKey("lemon"))
        assertEquals(NoteColor.SAGE, NoteColor.fromKey("sage"))
        assertEquals(NoteColor.AQUA, NoteColor.fromKey("aqua"))
        assertEquals(NoteColor.PERIWINKLE, NoteColor.fromKey("periwinkle"))
        assertEquals(NoteColor.LAVENDER, NoteColor.fromKey("unknown_key"))
        assertEquals(14, NoteColor.autoPalette.size)
        assertFalse(NoteColor.autoPalette.contains(NoteColor.NEUTRAL))
    }

    @Test
    fun noteColorPalette_meetsStrictContrastInBothLightAndDarkThemes() {
        val lightCanvas = Color(0xFFECE8F3)
        val lightPinned = Color(0xFFF7F5FC)
        val darkCanvas = Color(0xFF23242B)
        val darkPinned = Color(0xFF2B2D36)
        for (color in NoteColor.entries) {
            val lightFg = contrastRatio(color.lightContainer, color.lightOnContainer)
            val lightSub = contrastRatio(color.lightContainer, color.lightSecondaryText)
            val lightDistCanvas = perceptualDistance(color.lightContainer, lightCanvas)
            val lightDistPinned = perceptualDistance(color.lightContainer, lightPinned)
            val darkFg = contrastRatio(color.darkContainer, color.darkOnContainer)
            val darkSub = contrastRatio(color.darkContainer, color.darkSecondaryText)
            val darkVsCanvas = contrastRatio(color.darkContainer, darkCanvas)
            val darkVsPinned = contrastRatio(color.darkContainer, darkPinned)

            assertTrue("${color.key} light primary contrast too low: $lightFg", lightFg >= 7.0f)
            assertTrue("${color.key} light secondary contrast too low: $lightSub", lightSub >= 5.5f)
            assertTrue("${color.key} light card too close to canvas: dE=$lightDistCanvas", lightDistCanvas >= 17.5f)
            assertTrue("${color.key} light card too close to pinned tray: dE=$lightDistPinned", lightDistPinned >= 25.0f)
            assertTrue("${color.key} dark primary contrast too low: $darkFg", darkFg >= 7.0f)
            assertTrue("${color.key} dark secondary contrast too low: $darkSub", darkSub >= 5.0f)
            assertTrue("${color.key} dark card vs canvas contrast too low: $darkVsCanvas", darkVsCanvas >= 6.0f)
            assertTrue("${color.key} dark card vs pinned tray contrast too low: $darkVsPinned", darkVsPinned >= 5.0f)
        }
    }

    @Test
    fun formatTimestamp_handlesTodayYesterdaySameYearAndEarlierYear() {
        val todayTs = ZonedDateTime.of(2026, 11, 27, 18, 45, 0, 0, utc)
            .toInstant().toEpochMilli()
        val yesterdayTs = ZonedDateTime.of(2026, 11, 26, 9, 15, 0, 0, utc)
            .toInstant().toEpochMilli()
        val sameYearTs = ZonedDateTime.of(2026, 5, 14, 12, 0, 0, 0, utc)
            .toInstant().toEpochMilli()
        val earlierYearTs = ZonedDateTime.of(2025, 11, 24, 12, 0, 0, 0, utc)
            .toInstant().toEpochMilli()

        assertEquals(
            "Idag 18:45",
            NoteDateFormatter.formatTimestamp(
                epochMillis = todayTs,
                todayWithTimeTemplate = "Idag %1\$s",
                yesterdayLabel = "Igår",
                is24Hour = true,
                nowMillis = now,
                zoneId = utc,
                locale = Locale.forLanguageTag("sv-SE")
            )
        )

        assertEquals(
            "Today 6:45 PM",
            NoteDateFormatter.formatTimestamp(
                epochMillis = todayTs,
                todayWithTimeTemplate = "Today %1\$s",
                yesterdayLabel = "Yesterday",
                is24Hour = false,
                nowMillis = now,
                zoneId = utc,
                locale = Locale.US
            )
        )

        assertEquals(
            "Igår",
            NoteDateFormatter.formatTimestamp(
                epochMillis = yesterdayTs,
                todayWithTimeTemplate = "Idag %1\$s",
                yesterdayLabel = "Igår",
                is24Hour = true,
                nowMillis = now,
                zoneId = utc,
                locale = Locale.forLanguageTag("sv-SE")
            )
        )

        val sameYearFormatted = NoteDateFormatter.formatTimestamp(
            epochMillis = sameYearTs,
            todayWithTimeTemplate = "Today %1\$s",
            yesterdayLabel = "Yesterday",
            is24Hour = true,
            nowMillis = now,
            zoneId = utc,
            locale = Locale.US
        )
        assertTrue("Expected '14 May', got '$sameYearFormatted'", sameYearFormatted.contains("14") && sameYearFormatted.contains("May"))
        assertFalse(sameYearFormatted.contains("2026"))

        val earlierYearFormatted = NoteDateFormatter.formatTimestamp(
            epochMillis = earlierYearTs,
            todayWithTimeTemplate = "Today %1\$s",
            yesterdayLabel = "Yesterday",
            is24Hour = true,
            nowMillis = now,
            zoneId = utc,
            locale = Locale.US
        )
        assertTrue("Expected year 2025 in '$earlierYearFormatted'", earlierYearFormatted.contains("24") && earlierYearFormatted.contains("2025"))
        assertEquals("", NoteDateFormatter.formatTimestamp(0L, "Today %1\$s", "Yesterday", true, now, utc))
    }

    @Test
    fun hasDistinctEditTime_requiresMoreThanSixtySecondsDifference() {
        assertFalse(NoteDateFormatter.hasDistinctEditTime(1_000_000L, 1_000_000L))
        assertFalse(NoteDateFormatter.hasDistinctEditTime(1_000_000L, 1_060_000L))
        assertTrue(NoteDateFormatter.hasDistinctEditTime(1_000_000L, 1_060_001L))
        assertFalse(NoteDateFormatter.hasDistinctEditTime(0L, 1_060_001L))
    }
}
