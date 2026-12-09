export type ContactField = 'linkedin' | 'instagram' | 'phone';

export const CONTACT_FIELDS: ContactField[] = ['linkedin', 'instagram', 'phone'];

export const CONTACT_LABEL: Record<ContactField, string> = {
  linkedin: 'LinkedIn',
  instagram: 'Instagram',
  phone: 'טלפון',
};

/** What the other person chose to show me (only the fields they shared hold a value). */
export interface SharedContacts {
  linkedin_url: string | null;
  instagram_handle: string | null;
  phone: string | null;
}
