package app.kluddra.android.ui.theme

import androidx.compose.ui.graphics.Color

/**
 * Perceptual hue families used by the smart auto-color picker so consecutive notes
 * never land on visually similar hues (e.g. Rose -> Salmon -> Peach, or Mint -> Pistachio).
 */
enum class NoteColorFamily {
    PURPLE,
    WARM_CORAL,
    YELLOW_SAND,
    GREEN,
    CYAN_BLUE,
    NEUTRAL
}

/**
 * 15 curated expressive card colors for Kluddra notes (arranged in 3 harmonious rows of 5).
 * Every single color is WCAG-calibrated in BOTH Light Mode (#ECE8F3 canvas) and Dimmed Dark Mode
 * (#23242B canvas / #2B2D36 pinned tray) with >= 7:1 primary ink contrast and >= 6:1 dark-canvas
 * contrast — including Neutral (crisp paper white in Light, luminous cool mist in Dark).
 */
enum class NoteColor(
    val key: String,
    val family: NoteColorFamily,
    val lightContainer: Color,
    val lightOnContainer: Color,
    val lightSecondaryText: Color,
    val darkContainer: Color,
    val darkOnContainer: Color,
    val darkSecondaryText: Color,
    val swatchLight: Color,
    val swatchDark: Color
) {
    // Row 1: Warm & Floral (Lavender, Lilac, Rose, Salmon, Peach)
    LAVENDER(
        key = "lavender",
        family = NoteColorFamily.PURPLE,
        lightContainer = Color(0xFFD5C5FA),
        lightOnContainer = Color(0xFF1E1533),
        lightSecondaryText = Color(0xFF423561),
        darkContainer = Color(0xFFC7B4F7),
        darkOnContainer = Color(0xFF171126),
        darkSecondaryText = Color(0xFF33274D),
        swatchLight = Color(0xFFBFA6F7),
        swatchDark = Color(0xFFC7B4F7)
    ),
    LILAC(
        key = "lilac",
        family = NoteColorFamily.PURPLE,
        lightContainer = Color(0xFFF2CEF7),
        lightOnContainer = Color(0xFF2F1135),
        lightSecondaryText = Color(0xFF582761),
        darkContainer = Color(0xFFE39EEB),
        darkOnContainer = Color(0xFF250A2B),
        darkSecondaryText = Color(0xFF4A1E54),
        swatchLight = Color(0xFFE6ACF0),
        swatchDark = Color(0xFFE39EEB)
    ),
    ROSE(
        key = "rose",
        family = NoteColorFamily.WARM_CORAL,
        lightContainer = Color(0xFFFFCEE1),
        lightOnContainer = Color(0xFF33101F),
        lightSecondaryText = Color(0xFF5C283E),
        darkContainer = Color(0xFFF5A6C6),
        darkOnContainer = Color(0xFF260A16),
        darkSecondaryText = Color(0xFF4D1E32),
        swatchLight = Color(0xFFFAA9C9),
        swatchDark = Color(0xFFF5A6C6)
    ),
    SALMON(
        key = "salmon",
        family = NoteColorFamily.WARM_CORAL,
        lightContainer = Color(0xFFFFCFC0),
        lightOnContainer = Color(0xFF331309),
        lightSecondaryText = Color(0xFF5E2C1D),
        darkContainer = Color(0xFFF29372),
        darkOnContainer = Color(0xFF240C05),
        darkSecondaryText = Color(0xFF471B0E),
        swatchLight = Color(0xFFF7AA92),
        swatchDark = Color(0xFFF29372)
    ),
    PEACH(
        key = "peach",
        family = NoteColorFamily.WARM_CORAL,
        lightContainer = Color(0xFFFFDCB2),
        lightOnContainer = Color(0xFF331C06),
        lightSecondaryText = Color(0xFF5D3A18),
        darkContainer = Color(0xFFF7B46E),
        darkOnContainer = Color(0xFF261403),
        darkSecondaryText = Color(0xFF4B2B0D),
        swatchLight = Color(0xFFF8C07E),
        swatchDark = Color(0xFFF7B46E)
    ),

    // Row 2: Sunlit & Botanical (Butter, Lemon, Pistachio, Sage, Mint)
    BUTTER(
        key = "butter",
        family = NoteColorFamily.YELLOW_SAND,
        lightContainer = Color(0xFFFCE99E),
        lightOnContainer = Color(0xFF2B2205),
        lightSecondaryText = Color(0xFF544515),
        darkContainer = Color(0xFFF0D569),
        darkOnContainer = Color(0xFF211A03),
        darkSecondaryText = Color(0xFF42360D),
        swatchLight = Color(0xFFF5D86E),
        swatchDark = Color(0xFFF0D569)
    ),
    LEMON(
        key = "lemon",
        family = NoteColorFamily.YELLOW_SAND,
        lightContainer = Color(0xFFEAF4A4),
        lightOnContainer = Color(0xFF232B06),
        lightSecondaryText = Color(0xFF465217),
        darkContainer = Color(0xFFD6E374),
        darkOnContainer = Color(0xFF1B2104),
        darkSecondaryText = Color(0xFF384510),
        swatchLight = Color(0xFFDCE87C),
        swatchDark = Color(0xFFD6E374)
    ),
    PISTACHIO(
        key = "pistachio",
        family = NoteColorFamily.GREEN,
        lightContainer = Color(0xFFCFEFB0),
        lightOnContainer = Color(0xFF162B0B),
        lightSecondaryText = Color(0xFF315022),
        darkContainer = Color(0xFFB2E07E),
        darkOnContainer = Color(0xFF112108),
        darkSecondaryText = Color(0xFF274219),
        swatchLight = Color(0xFFB3DE87),
        swatchDark = Color(0xFFB2E07E)
    ),
    SAGE(
        key = "sage",
        family = NoteColorFamily.GREEN,
        lightContainer = Color(0xFFC8E6C3),
        lightOnContainer = Color(0xFF102914),
        lightSecondaryText = Color(0xFF2A4D30),
        darkContainer = Color(0xFF9AD194),
        darkOnContainer = Color(0xFF0B210E),
        darkSecondaryText = Color(0xFF1E4224),
        swatchLight = Color(0xFFA7D4A1),
        swatchDark = Color(0xFF9AD194)
    ),
    MINT(
        key = "mint",
        family = NoteColorFamily.GREEN,
        lightContainer = Color(0xFFC2F0E0),
        lightOnContainer = Color(0xFF0A2B22),
        lightSecondaryText = Color(0xFF214E42),
        darkContainer = Color(0xFF8CE0C5),
        darkOnContainer = Color(0xFF06211A),
        darkSecondaryText = Color(0xFF164035),
        swatchLight = Color(0xFF95E2C8),
        swatchDark = Color(0xFF8CE0C5)
    ),

    // Row 3: Cool & Stationery Neutrals (Aqua, Sky, Periwinkle, Sand, Neutral)
    AQUA(
        key = "aqua",
        family = NoteColorFamily.CYAN_BLUE,
        lightContainer = Color(0xFFBCECF5),
        lightOnContainer = Color(0xFF082730),
        lightSecondaryText = Color(0xFF1D4A57),
        darkContainer = Color(0xFF7ED6E6),
        darkOnContainer = Color(0xFF051E26),
        darkSecondaryText = Color(0xFF143D4A),
        swatchLight = Color(0xFF8CDCEA),
        swatchDark = Color(0xFF7ED6E6)
    ),
    SKY(
        key = "sky",
        family = NoteColorFamily.CYAN_BLUE,
        lightContainer = Color(0xFFC4E4FF),
        lightOnContainer = Color(0xFF0C2233),
        lightSecondaryText = Color(0xFF24455E),
        darkContainer = Color(0xFF94CCF8),
        darkOnContainer = Color(0xFF081A29),
        darkSecondaryText = Color(0xFF1A3852),
        swatchLight = Color(0xFF98CFFC),
        swatchDark = Color(0xFF94CCF8)
    ),
    PERIWINKLE(
        key = "periwinkle",
        family = NoteColorFamily.CYAN_BLUE,
        lightContainer = Color(0xFFCEDBFF),
        lightOnContainer = Color(0xFF131D3D),
        lightSecondaryText = Color(0xFF2F3D6B),
        darkContainer = Color(0xFFA3B8FA),
        darkOnContainer = Color(0xFF0D1530),
        darkSecondaryText = Color(0xFF243159),
        swatchLight = Color(0xFFAABFF9),
        swatchDark = Color(0xFFA3B8FA)
    ),
    SAND(
        key = "sand",
        family = NoteColorFamily.YELLOW_SAND,
        lightContainer = Color(0xFFEAE0C8),
        lightOnContainer = Color(0xFF2A2218),
        lightSecondaryText = Color(0xFF544838),
        darkContainer = Color(0xFFD9C5A3),
        darkOnContainer = Color(0xFF211A10),
        darkSecondaryText = Color(0xFF443828),
        swatchLight = Color(0xFFDACAA9),
        swatchDark = Color(0xFFD9C5A3)
    ),
    NEUTRAL(
        key = "neutral",
        family = NoteColorFamily.NEUTRAL,
        // Crisp cool Nordic slate-mist gray in Light Mode (distinct from both #ECE8F3 canvas and #F7F5FC pinned tray!)
        lightContainer = Color(0xFFCFD5E4),
        lightOnContainer = Color(0xFF181A22),
        lightSecondaryText = Color(0xFF3A3F52),
        // Luminous cool mist-stone in Dark Mode (11.1:1 vs #23242B canvas, 12.5:1 text contrast!)
        darkContainer = Color(0xFFD6DBE6),
        darkOnContainer = Color(0xFF181A22),
        darkSecondaryText = Color(0xFF3A3F52),
        swatchLight = Color(0xFFB8C0D4),
        swatchDark = Color(0xFFD6DBE6)
    );

    fun container(darkTheme: Boolean): Color = if (darkTheme) darkContainer else lightContainer
    fun onContainer(darkTheme: Boolean): Color = if (darkTheme) darkOnContainer else lightOnContainer
    fun secondaryText(darkTheme: Boolean): Color = if (darkTheme) darkSecondaryText else lightSecondaryText
    fun swatch(darkTheme: Boolean): Color = if (darkTheme) swatchDark else swatchLight

    /**
     * Softly tinted canvas color for the Note Editor screen: airy pastel stationery wash in
     * Light Mode and dimmed pigmented slate in Dark Mode, preserving effortless readability.
     */
    fun editorBackground(darkTheme: Boolean, neutralBackground: Color): Color = when (this) {
        LAVENDER -> if (darkTheme) Color(0xFF262330) else Color(0xFFF3EEFD)
        LILAC -> if (darkTheme) Color(0xFF2B212E) else Color(0xFFFAEEFC)
        ROSE -> if (darkTheme) Color(0xFF2B2128) else Color(0xFFFFEEF5)
        SALMON -> if (darkTheme) Color(0xFF2C2221) else Color(0xFFFFEFE9)
        PEACH -> if (darkTheme) Color(0xFF2B241C) else Color(0xFFFFF4E6)
        BUTTER -> if (darkTheme) Color(0xFF29261E) else Color(0xFFFEF8DF)
        LEMON -> if (darkTheme) Color(0xFF26291D) else Color(0xFFF9FCE5)
        PISTACHIO -> if (darkTheme) Color(0xFF212922) else Color(0xFFEDF8E2)
        SAGE -> if (darkTheme) Color(0xFF202822) else Color(0xFFEEF6EC)
        MINT -> if (darkTheme) Color(0xFF1D2926) else Color(0xFFE9FAF4)
        AQUA -> if (darkTheme) Color(0xFF1C282B) else Color(0xFFEAF9FC)
        SKY -> if (darkTheme) Color(0xFF1F2730) else Color(0xFFEAF5FF)
        PERIWINKLE -> if (darkTheme) Color(0xFF212432) else Color(0xFFEEF2FF)
        SAND -> if (darkTheme) Color(0xFF28251F) else Color(0xFFF8F3EA)
        NEUTRAL -> if (darkTheme) neutralBackground else Color(0xFFEAEDF5)
    }

    companion object {
        /**
         * 14 vibrant curated colors in high-contrast interleaved order so sequential auto-picks
         * always jump cleanly across distinct hue families.
         */
        val autoPalette: List<NoteColor> = listOf(
            LAVENDER, BUTTER, SKY, ROSE, PISTACHIO, PEACH, AQUA,
            LILAC, LEMON, PERIWINKLE, SALMON, MINT, SAND, SAGE
        )

        fun fromKey(key: String?): NoteColor {
            if (key.isNullOrBlank()) return LAVENDER
            return entries.firstOrNull { it.key.equals(key, ignoreCase = true) } ?: LAVENDER
        }

        /**
         * Resolves a stable color for legacy notes created before the color field existed.
         */
        fun resolveForNote(colorKey: String?, noteId: String): NoteColor {
            if (!colorKey.isNullOrBlank()) return fromKey(colorKey)
            val idx = (noteId.hashCode() and Int.MAX_VALUE) % autoPalette.size
            return autoPalette[idx]
        }

        /**
         * Picks a visually distinct color for a newly created note:
         * - Advances around the high-contrast [autoPalette] ring starting right after [lastAutoColorKey]
         *   so consecutive new notes rotate cleanly even when many notes already exist.
         * - Avoids exact colors of the top 3 neighboring notes AND [lastAutoColorKey].
         * - Avoids visually similar [NoteColorFamily] hues of the top 2 neighboring notes AND [lastAutoColorKey].
         */
        fun pickAvoidingNeighbors(
            neighborColorKeys: List<String>,
            lastAutoColorKey: String? = null
        ): NoteColor {
            val lastAuto = lastAutoColorKey
                ?.takeIf { it.isNotBlank() }
                ?.let { key -> autoPalette.firstOrNull { it.key.equals(key, ignoreCase = true) } }

            val neighborColors = neighborColorKeys
                .take(3)
                .mapNotNull { k -> autoPalette.firstOrNull { it.key.equals(k, ignoreCase = true) } }

            val forbiddenColors = buildSet {
                addAll(neighborColors)
                if (lastAuto != null) add(lastAuto)
            }
            val forbiddenFamilies = buildSet {
                neighborColors.take(2).forEach { add(it.family) }
                if (lastAuto != null) add(lastAuto.family)
            }

            val startIdx = if (lastAuto != null) {
                (autoPalette.indexOf(lastAuto) + 1) % autoPalette.size
            } else {
                0
            }
            val orderedRing = List(autoPalette.size) { offset ->
                autoPalette[(startIdx + offset) % autoPalette.size]
            }

            // Tier 1: Distinct color AND distinct hue family from top neighbors + last auto color.
            orderedRing.firstOrNull { it !in forbiddenColors && it.family !in forbiddenFamilies }?.let {
                return it
            }
            // Tier 2: Distinct color AND distinct family from last auto color.
            orderedRing.firstOrNull {
                it !in forbiddenColors && (lastAuto == null || it.family != lastAuto.family)
            }?.let { return it }
            // Tier 3: Any color different from last auto color and immediate neighbor.
            val immediate = neighborColors.firstOrNull()
            return orderedRing.firstOrNull { it != lastAuto && it != immediate }
                ?: orderedRing.firstOrNull { it != lastAuto }
                ?: LAVENDER
        }
    }
}
