package dev.anlyzr.domain.project;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

import java.util.List;

@Converter
public class StringListJsonConverter implements AttributeConverter<List<String>, String> {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final TypeReference<List<String>> STRINGS = new TypeReference<>() {};

    @Override
    public String convertToDatabaseColumn(List<String> values) {
        if (values == null) return null;
        try { return JSON.writeValueAsString(values); }
        catch (Exception error) { throw new IllegalArgumentException("Invalid ICP list", error); }
    }

    @Override
    public List<String> convertToEntityAttribute(String value) {
        if (value == null || value.isBlank()) return null;
        try { return JSON.readValue(value, STRINGS); }
        catch (Exception error) { throw new IllegalArgumentException("Invalid stored ICP list", error); }
    }
}
