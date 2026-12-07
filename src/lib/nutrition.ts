import { FunctionsHttpError } from '@supabase/supabase-js'
import { useMutation } from '@tanstack/react-query'
import { supabase } from './supabase'

type Nutrients = { kcal: number; protein: number; carbs: number; fat: number; total_sugar: number; added_sugar: number }
export type NutrientItem = Nutrients & { name: string; grams: number; estimated: boolean }
export type NutrientLookup = { items: NutrientItem[]; totals: Nutrients & { grams: number }; remaining: number; limit: number }

const UNAVAILABLE = "AI isn't working right now. Please enter the values manually."

/** Asks the `nutrition` Edge Function to estimate a typed meal. Errors carry a message ready to show. */
export function useNutrientLookup() {
  return useMutation({
    mutationFn: async (text: string): Promise<NutrientLookup> => {
      const { data, error } = await supabase.functions.invoke<NutrientLookup>('nutrition', { body: { text } })
      if (error) {
        const body = error instanceof FunctionsHttpError ? await error.context.json().catch(() => null) : null
        throw new Error(body?.error ?? UNAVAILABLE)
      }
      if (!data?.items.length) throw new Error("Couldn't find any food in that. Try e.g. \"2 roti + 1 katori dal\".")
      return data
    },
  })
}
