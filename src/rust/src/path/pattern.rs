// Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
//! Subconjunto portátil de regex. Limites de compilação e custo total por consulta.
use crate::Failure;
use regex::{Regex, RegexBuilder};
use std::collections::HashMap;

pub(super) struct Pattern {
    engine: Regex,
    weight: u64,
    repeats: bool,
    position: usize,
}

pub(super) type Patterns = HashMap<(String, String), Regex>;

impl Pattern {
    pub(super) fn compile(
        pattern: String,
        flags: String,
        position: usize,
        cache: &mut Patterns,
    ) -> Result<Self, Failure> {
        let error = || Failure::RegexSyntax(position);
        let flags = match flags.as_str() {
            "mi" => "im",
            "" | "i" | "m" | "im" => &flags,
            _ => return Err(error()),
        };
        let choices = pattern.matches(['?', '|']).count();
        let repeats = pattern.matches(['+', '*']).count();
        if choices > 6
            || repeats > 1
            || (repeats != 0 && pattern.contains(['(', '?']))
            || pattern.contains("(?")
            || pattern.contains(['{', '}'])
        {
            return Err(error());
        }
        let mut chars = pattern.chars();
        while let Some(ch) = chars.next() {
            if ch == '\\'
                && !chars
                    .next()
                    .is_some_and(|c| r"nrtf.\^$|?*+()[]-".contains(c))
            {
                return Err(error());
            }
        }
        let weight = (pattern.encode_utf16().count() as u64 + 1) << choices;
        let key = (pattern, flags.to_owned());
        let engine = if let Some(engine) = cache.get(&key) {
            engine.clone()
        } else {
            let compiled = RegexBuilder::new(&key.0)
                .case_insensitive(flags.contains('i'))
                .multi_line(flags.contains('m'))
                .size_limit(512 * 1024)
                .dfa_size_limit(256 * 1024)
                .nest_limit(64)
                .build()
                .map_err(|_| error())?;
            cache.insert(key, compiled.clone());
            compiled
        };
        Ok(Self {
            engine,
            weight,
            repeats: repeats > 0,
            position,
        })
    }

    pub(super) fn matches(&self, text: &str, work: &mut u64) -> Result<bool, Failure> {
        let n = text.encode_utf16().count() as u64 + 1;
        let cost = self
            .weight
            .saturating_mul(n)
            .saturating_mul(if self.repeats { n } else { 1 });
        *work = work
            .checked_sub(cost)
            .ok_or(Failure::RegexLimit(self.position))?;
        Ok(self.engine.is_match(text))
    }
}
