'use server';
/**
 * @fileOverview An AI agent for generating compelling property descriptions.
 *
 * - generateDescription - A function that handles the description generation.
 * - GenerateDescriptionInput - The input type for the generateDescription function.
 * - GenerateDescriptionOutput - The return type for the generateDescription function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const GenerateDescriptionInputSchema = z.object({
  propertyType: z.string().describe('The type of property (e.g., Apartment, Duplex, Land, Office Space, Warehouse, Shop).'),
  listingType: z.string().optional().describe('The transaction listing type (e.g., RENT, SALE, LEASE, SHORTLET, JOINT_VENTURE).'),
  listingCategory: z.string().optional().describe('The property category (RESIDENTIAL, COMMERCIAL, INDUSTRIAL, LAND).'),
  city: z.string().describe('The city where the property is located.'),
  state: z.string().describe('The state where the property is located.'),
  bedrooms: z.string().optional().describe('The number of bedrooms, if residential.'),
  bathrooms: z.string().optional().describe('The number of bathrooms or restrooms, if applicable.'),
  sqft: z.string().optional().describe('The total area in square meters, if provided.'),
  features: z.array(z.string()).describe('A list of key features or infrastructure.'),
  title: z.string().describe('The title of the property listing.'),
});
export type GenerateDescriptionInput = z.infer<typeof GenerateDescriptionInputSchema>;

const GenerateDescriptionOutputSchema = z.object({
  description: z.string().describe('The generated property description, written in a compelling and professional tone.'),
});
export type GenerateDescriptionOutput = z.infer<typeof GenerateDescriptionOutputSchema>;

export async function generateDescription(input: GenerateDescriptionInput): Promise<GenerateDescriptionOutput> {
  return generateDescriptionFlow(input);
}

const prompt = ai.definePrompt({
  name: 'generateDescriptionPrompt',
  input: {schema: GenerateDescriptionInputSchema},
  output: {schema: GenerateDescriptionOutputSchema},
  prompt: `You are an expert Nigerian real estate copywriter. Generate a compelling, factual, professional single-paragraph listing description tailored strictly to the listing type and property category below. Do NOT mention bedrooms or living rooms if the property is Land, Commercial, or Industrial.

Property Details:
- Listing Title: {{{title}}}
- Listing Type: {{{listingType}}}
- Category: {{{listingCategory}}}
- Property Sub-Type: {{{propertyType}}}
- Location: {{{city}}}, {{{state}}}
{{#if bedrooms}}- Bedrooms: {{{bedrooms}}}{{/if}}
{{#if bathrooms}}- Bathrooms / Restrooms: {{{bathrooms}}}{{/if}}
{{#if sqft}}- Area (sqm): {{{sqft}}}{{/if}}
- Key Features: {{#each features}}{{{this}}}{{#unless @last}}, {{/unless}}{{/each}}

Generate one well-written paragraph for the property description.`,
});

const generateDescriptionFlow = ai.defineFlow(
  {
    name: 'generateDescriptionFlow',
    inputSchema: GenerateDescriptionInputSchema,
    outputSchema: GenerateDescriptionOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    return output!;
  }
);
